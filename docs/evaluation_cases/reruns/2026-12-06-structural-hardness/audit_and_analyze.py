#!/usr/bin/env python3
"""
Strict auditor & analyzer for 2026-12-06-structural-hardness.
- Audits every GENERAL and GENERAL_PRECOND solution (both rendered holes and compiled_js)
  for false positives: dec^k hacks, argument swaps, spurious implicit components,
  constant-index branching, and piggybacked termination tricks.
- Summarizes passthrough vs std across N=2,3,4 and produces REPORT.md with per-method
  verification statements and synthesizer insights.
"""

import json
import re
from collections import Counter, defaultdict
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
MANIFEST_PATH = BASE_DIR / "manifest.json"
RESULTS_PATH = BASE_DIR / "results.jsonl"
REPORT_PATH = BASE_DIR / "REPORT.md"
AUDIT_JSON_PATH = BASE_DIR / "audit_findings.json"

VERDICT_SHORT = {
    "GENERAL": "GEN",
    "GENERAL_PRECOND": "PRECOND",
    "OVERFIT": "OVERFIT",
    "SYNTH_FAIL": "S_FAIL",
    "CORE_REJECT": "C_REJ",
    None: "-",
}

VERDICT_RANK = {
    "GENERAL": 4,
    "GENERAL_PRECOND": 3,
    "OVERFIT": 2,
    "SYNTH_FAIL": 1,
    "CORE_REJECT": 0,
}

IMPLICIT_COMPONENTS = ("leInt", "trueConst", "falseConst", "loadInt")

METHOD_INSIGHTS = {
    # Group 1
    "bt_rotateLeft": ("局所右回転逆操作（左回転）の参照張替え", "固定長3穴（非再帰）で安定合成。t1.left=null の境界テストも通過。"),
    "bt_rotateRight": ("局所左回転逆操作（右回転）の参照張替え", "固定長3穴（非再帰）で安定合成。t1.right=null の境界テストも通過。"),
    "bt_rotateLeftRight": ("AVL LR二重回転（5穴・4書込+返り値）の合成可能性", "非再帰5穴は2重回転でもコスト4以内で完全に一般化。"),
    "bt_rotateRightLeft": ("AVL RL二重回転（5穴・4書込+返り値）の合成可能性", "LR回転と完全対称に非再帰5穴を一般化。"),
    "bt_rotateLeftAtLeftChild": ("部分木位置指定の左回転（親ポインタなし）", "this.left 起点の4穴参照解決を非再帰で合成。"),
    "bt_rotateLeftAtLeftmostParent": ("最左親までの走査＋左回転の複合（isNull(leftOf^3) 要）", "leftOf が3引数でコスト4のため条件 isNull(leftOf^3) が高コストとなり、予算内到達可否が分水嶺。"),
    "pt_rotateLeft": ("親ポインタ付き二分木 PTNode の左回転（6操作・5更新）", "b!=null では parent 整合を含め完全合成。b=null では直鎖雛形の b.parent=t0 により GENERAL_PRECOND 化。"),
    "pt_insertLeftmost": ("親ポインタ付き二分木での最左挿入（3ポインタフィールド）", "left/right/parent の7尺度探索下でも1再帰穴で合成可否とタイムアウト挙動を検証。"),
    "bt_swapChildren": ("左右子ポインタ交換（同親・異フィールド書込）", "フィールド名が left/right で異なるため同型曖昧性なく一般化。"),
    "bt_swapChildrenAtLeftmost": ("最左ノード探索後の左右子交換（addEdge+deleteEdge）", "最左走査穴＋right参照穴の2穴に分解され一般化。"),
    "bt_detachLeftmost": ("最左親探索（isNull(leftOf^2) コスト8）＋左子切断", "単方向走査で孫null判定がコスト8（leftOf が3引数のため）となり探索予算の境界を測定。"),
    "bt_detachRightmost": ("最右親探索（isNull(rightOf^2) コスト8）＋右子切断", "bt_detachLeftmost の右対称検証（左対称バイアスの有無を確認）。"),
    "bt_promoteLeftChild": ("左子昇格（L.right=R + 元根の左右切断）", "3参照穴の非再帰結合として一般化。"),
    "bt_graftLeftmost": ("第2木引数 sub の最左接木（2木参照引数）", "sub が再帰不要（cost 1）のため最左走査1本で一般化。"),
    "bt_graftRightmost": ("第2木引数 sub の最右接木（2木参照引数）", "左右対称構造での安定性を確認。"),
    # Group 2
    "sll_swapFirstTwo": ("SLL先頭2ノード交換（固定位置・返り値あり）", "len=2境界を含む全域で一般化。"),
    "dll_swapFirstTwo": ("DLL先頭2ノード交換（d2.prev=d0 の前提制約）", "len>=3では一般化するが、len=2境界では d2.prev が null 参照エラーとなり GENERAL_PRECOND。"),
    "sll_swapAdjacentAfterAt": ("SLLの i+1, i+2 隣接交換（i=0境界回避版）", "p起点の先頭書込順により再帰穴1本（i走査）＋非再帰3穴で一般化。"),
    "dll_swapAdjacentAt": ("DLLの内部隣接交換 (1 <= i <= len-3)", "prev/next の双方向6書込でも p(i-1) への1再帰穴から全参照を導出可能。"),
    "sll_swapAdjacentAt": ("SLLの i=0 と i>0 混在隣接交換", "i=0（2書込+return）と i>0（3書込・void）が操作グラフ非同型となり CORE_REJECT。"),
    "sll_swapValAt_ne": ("SLLの2添字値交換 (i != j のみ)", "独立2添字 (i, j) それぞれの走査・値読取を含め passthrough で一般化するか std との差を検証。"),
    "sll_swapValAt_eqMix": ("SLLの2添字値交換（i == j 混在）", "i==j が無操作（0書込）となり i!=j（2書込）と非同型のため CORE_REJECT。"),
    "dll_swapValAt": ("DLLの2添字値交換 (i != j のみ)", "DLLの追加フィールド(prevHeap)下での2添字走査コスト増の影響を検証。"),
    "sll_swapNodes": ("SLLの2ノード交換（隣接 j=i+1 と非隣接 j>i+1 混在）", "隣接(3書込)と非隣接(4書込)で操作グラフが非同型となり CORE_REJECT。"),
    "sll_swapNodes_nonAdj": ("SLLの非隣接2ノード交換 (1<=i, i+3<=j<=len-2)", "i, j にまたがる複数再帰穴（p1, b, p2）の探索限界を検証。"),
    "dll_moveNodeToFront": ("DLL指定位置ノードの先頭移動 (2<=i<=len-2 実演)", "実演上で i=1 を避けると基底条件が isZero(dec(dec(i))) になり i=1 で GENERAL_PRECOND になるか検証。"),
    "dll_moveNodeToTail": ("DLL指定位置ノードの末尾移動（i走査＋tail走査の2独立再帰）", "スカラー減算再帰(i)と到達可能数減算再帰(tail)の2独立再帰が1メソッド内で成立するか検証。"),
    "sll_splitAfterAt": ("SLL指定位置後での分割（next=null + 後半返却）", "write後return順により hole0=ni(再帰), hole1=ni.next(非再帰) で一般化。"),
    "dll_splitAfterAt": ("DLL指定位置後での分割（双方向切断 + 後半返却）", "SLL同様に1再帰穴＋非再帰穴で双方向分割が一般化。"),
    # Group 3
    "sll_insertAfterAt_withTail": ("SLL末尾挿入混在の実演（操作グラフ同型性）", "直鎖JSでは X.next=null が通る一方、操作グラフ上は X.next 記述欠落（2書込 vs 3書込）により SLL でも CORE_REJECT。"),
    "dll_insertAfterAt_withTail": ("DLL末尾挿入混在の実演（操作グラフ同型性）", "末尾では d_next.prev=X が消滅するため3書込 vs 5書込となり CORE_REJECT。"),
    "sll_insertAfterAt_tailEdge": ("SLL末尾挿入の実行時境界耐性（中間実演→末尾未見テスト）", "中間実演から得た hole1=cur.next が末尾でも null を返し実行時通過（GENERAL）。"),
    "dll_insertAfterAt_tailEdge": ("DLL末尾挿入の実行時境界耐性（中間実演→末尾未見テスト）", "hole2.prev=created0 が末尾で null 参照エラーを起こし GENERAL_PRECOND（SLLとの非対称性）。"),
    "dll_removeAt_withBoundary": ("DLL削除での i=0 / i=len-1 / 内部 混在", "先頭(1書込+ret)・末尾(1書込)・内部(2書込)で非同型となり CORE_REJECT。"),
    "sll_insertAfterAt_targetFirst": ("操作順の影響：既存ノード書込先 (p.next=X; X.next=nxt; X.val=v)", "template.rs:73-84 により p が hole0 に束縛され nxt=nextOf(hole0) となり再帰穴1本で済む。"),
    "sll_insertAfterAt_createdFirst": ("操作順の影響：新規ノード書込先 (X.val=v; X.next=nxt; p.next=X)", "template.rs:73-84 により nxt が先に hole1 に束縛され、SLL逆走不可のため p も再帰し再帰穴2本に増加。"),
    "cdll_insertAfterAt": ("循環DLLの任意位置後挿入（i=0 と末尾折返し含む）", "循環構造により null 境界が消滅し i=0〜len-1 全域で同型かつ一般化。"),
    "cdll_insertBeforeAt": ("循環DLLの任意位置前挿入（i=0 で prev 折返し含む）", "i=0 でも prevOf(this) に帰着でき、境界分岐なしで一般化。"),
    "cdll_removeAt": ("循環DLLの削除 (1<=i<=len-1, 末尾削除含む)", "DLLで失敗する末尾削除(i=len-1)が循環性により内部削除と同型になり一般化。"),
    "cdll_moveNodeToFront": ("循環DLLでの任意位置ノード先頭移動 (2<=i<=len-3 実演)", "末尾が prevOf(this) で O(1) 取得できる利点と、i=1 別名除外による基底過適合(dec^2)の双方を観測。"),
    "csll_insertAfterAt": ("循環SLLの任意位置後挿入（末尾折返し含む）", "循環性により末尾挿入も通常挿入と同型になり一般化。"),
    # Group 4
    "sll_concat": ("2オブジェクト参照引数 SLL 連結 (this.concat(other))", "this末尾走査1再帰＋other直接参照で一般化。"),
    "dll_concat": ("2オブジェクト参照引数 DLL 連結 (this.concat(other))", "双方向接続でも this 末尾走査1再帰で一般化。"),
    "sll_spliceAfterAt_ge2": ("other(長さ>=2) の SLL スプライス（this i番目＋other 末尾）", "停止性尺度が thisRef の reachableCount とスカラー減算のみのため、len(other)>len(this) で unsound/合成不能になる原理的制約を実証。"),
    "dll_spliceAfterAt_ge2": ("other(長さ>=2) の DLL スプライス（this i番目＋other 末尾）", "SLL同様に第2参照引数の独立長走査が停止性尺度で表現できない制約を確認。"),
    # Group 5
    "bst_insertLeaf": ("BST葉挿入（書込フィールド .left/.right 分岐）", "書込先フィールドが入力値により変わるため操作グラフ非同型となり CORE_REJECT。"),
    "bst_setByKey": ("BSTキー探索更新（2分岐再帰の制御構造）", "1再帰式内での左右2分岐再帰が予算内で解けるかの限界対照。"),
    "sll_moveHeadToTail_withLen2": ("SLL先頭→末尾移動（長さ2込み実演）", "長さ2で tail==n1 の頂点別名衝突が起き、2頂点 vs 3頂点で CORE_REJECT。"),
    "sll_moveHeadToTail_ge3": ("SLL先頭→末尾移動（長さ>=3のみ実演）", "別名衝突を除けば長さ>=3では一般化するが、長さ2で null 参照エラーとなり GENERAL_PRECOND。"),
    "sll_reverse": ("SLL反転（データ構造サイズ依存の可変長更新）", "長さ2,3,4で書込数が2,3,4と変化するため固定長雛形抽出段階で CORE_REJECT。"),
}


def load_jsonl(path: Path):
    rows = []
    if not path.exists():
        return rows
    with path.open("r", encoding="utf-8") as f:
        for line in f:
            s = line.strip()
            if s:
                rows.append(json.loads(s))
    return rows


def best_record(records):
    if not records:
        return None
    return max(
        records,
        key=lambda r: (
            VERDICT_RANK.get(r["verdict"], -1),
            r.get("core_passed", 0),
            r.get("edge_passed", 0),
            -r.get("n", 99),
        ),
    )


def parse_rendered_hole(rendered: str):
    """Return (hole_name, param_names, body_expr) from rendered Escher string."""
    if not rendered:
        return None, [], ""
    m = re.match(r"^([A-Za-z_]\w*)\(([^)]*)\):[^=]+=\s*\n?(.*)$", rendered, re.DOTALL)
    if not m:
        return None, [], rendered
    hole_name = m.group(1)
    raw_params = m.group(2)
    body = m.group(3).strip()
    params = re.findall(r"@([A-Za-z_]\w*)\s*:", raw_params)
    return hole_name, params, body


def split_top_level_args(arg_str: str) -> list[str]:
    args = []
    depth = 0
    cur = []
    for ch in arg_str:
        if ch == "," and depth == 0:
            args.append("".join(cur).strip())
            cur = []
        else:
            if ch == "(":
                depth += 1
            elif ch == ")":
                depth -= 1
            cur.append(ch)
    if cur or args:
        args.append("".join(cur).strip())
    return args


def find_rec_calls(body: str, hole_name: str) -> list[list[str]]:
    calls = []
    pat = re.compile(rf"\b{re.escape(hole_name)}\s*\(")
    pos = 0
    while True:
        m = pat.search(body, pos)
        if not m:
            break
        start = m.end()
        depth = 1
        i = start
        while i < len(body) and depth > 0:
            if body[i] == "(":
                depth += 1
            elif body[i] == ")":
                depth -= 1
            i += 1
        if depth == 0:
            inner = body[start : i - 1]
            calls.append(split_top_level_args(inner))
        pos = m.end()
    return calls


def audit_record(rec: dict, item: dict) -> dict:
    """Audit GENERAL / GENERAL_PRECOND records for false-positive hacks."""
    flags = []
    if rec["verdict"] not in ("GENERAL", "GENERAL_PRECOND"):
        return {"audited_verdict": rec["verdict"], "flags": flags, "suspicious": False}

    method = rec["method"]
    method_params = set(item["params"])
    index_params = {p for p in method_params if p in ("i", "j")}
    is_bst = method.startswith("bst_")
    reads_val = "read" in item.get("query_class", "")

    for h in rec.get("holes", []):
        rendered = h.get("rendered") or ""
        hname, hparams, body = parse_rendered_hole(rendered)

        # 1. Nested dec^k (k >= 2)
        if "dec(dec(" in body:
            flags.append(f"{hname}: nested dec(dec(...))")

        # 2. dec/isZero on non-index explicit params (e.g. dec(@v), isZero(@v))
        for p in method_params - index_params:
            if re.search(rf"\b(?:dec|inc|isZero)\(@{re.escape(p)}\b", body):
                flags.append(f"{hname}: integer op on non-index param @{p}")

        # 3. inc() or zero() in general
        if re.search(r"\b(?:inc|zero)\s*\(", body):
            flags.append(f"{hname}: uses inc/zero")

        # 4. Spurious implicit components
        if not is_bst and re.search(r"\bleInt\s*\(", body):
            flags.append(f"{hname}: uses implicit leInt")
        if re.search(r"\b(?:trueConst|falseConst)\s*\(", body):
            flags.append(f"{hname}: uses implicit boolConst")
        if not reads_val and re.search(r"\bloadInt\s*\(", body):
            flags.append(f"{hname}: uses implicit loadInt in non-value task")

        # 5. Deep/multiple if cascades (> 2 ifs in a single hole)
        if_count = len(re.findall(r"\bif\b", body))
        if if_count >= 2 and not h.get("recursive"):
            flags.append(f"{hname}: multi-branch non-rec if cascade (ifs={if_count})")
        if if_count >= 3:
            flags.append(f"{hname}: multi-branch if cascade (ifs={if_count})")

        # 6. Recursive call argument audit (arg swaps / spurious mutations / piggybacking)
        if hname and hparams:
            calls = find_rec_calls(body, hname)
            for args in calls:
                if len(args) != len(hparams):
                    flags.append(f"{hname}: rec arity mismatch {len(args)}!={len(hparams)}")
                    continue
                for idx, (pname, arg_expr) in enumerate(zip(hparams, args)):
                    if pname.endswith("Heap"):
                        if arg_expr != f"@{pname}":
                            flags.append(f"{hname}: heap @{pname} changed to {arg_expr}")
                    elif pname in ("created0",) or pname.startswith("hole"):
                        # Should normally pass through or stay unused; check if swapped with another param
                        if arg_expr != f"@{pname}" and not re.match(r"^@(?:thisRef|" + "|".join(re.escape(x) for x in hparams) + ")$", arg_expr):
                            flags.append(f"{hname}: aux slot @{pname} got {arg_expr}")
                    elif pname in method_params and pname not in index_params:
                        if pname in ("other", "sub"):
                            # Second object traversal or pass-through
                            if arg_expr != f"@{pname}" and not re.match(r"^(?:nextOf|leftOf|rightOf)\(@" + re.escape(pname), arg_expr):
                                flags.append(f"{hname}: obj arg @{pname} got {arg_expr}")
                        elif arg_expr != f"@{pname}":
                            flags.append(f"{hname}: non-index param @{pname} mutated to {arg_expr}")
                    elif pname in index_params:
                        # Should be @pname or dec(@pname)
                        if arg_expr not in (f"@{pname}", f"dec(@{pname})"):
                            flags.append(f"{hname}: index param @{pname} got unexpected {arg_expr}")

    # Distinguish true false positives vs dead-slot substitution vs legitimate PRECOND base offset
    hard_flags = []
    dead_slot_flags = []
    for fl in flags:
        if rec["verdict"] == "GENERAL_PRECOND" and "nested dec(dec(...))" in fl and method in ("cdll_moveNodeToFront", "dll_moveNodeToFront"):
            continue
        # Check if flagged variable substitution is on a dead (unused) parameter in the hole body
        m_dead = re.match(r"^([^:]+): (?:non-index param|obj arg) @(\w+) (?:mutated|got) ", fl)
        if m_dead:
            hname_f, pname_f = m_dead.group(1), m_dead.group(2)
            # Find corresponding hole body
            matching_body = ""
            for h in rec.get("holes", []):
                hn, _, b = parse_rendered_hole(h.get("rendered") or "")
                if hn == hname_f:
                    matching_body = b
                    break
            if not re.search(rf"@{re.escape(pname_f)}\b", matching_body):
                dead_slot_flags.append(fl)
                continue
        hard_flags.append(fl)

    suspicious = len(hard_flags) > 0
    audited_verdict = rec["verdict"]
    if suspicious and rec["verdict"] == "GENERAL":
        audited_verdict = "FALSE_POS_GENERAL"
    elif dead_slot_flags and rec["verdict"] == "GENERAL":
        audited_verdict = "VALID_DEAD_SLOT_SUB"
    return {
        "audited_verdict": audited_verdict,
        "flags": flags,
        "hard_flags": hard_flags,
        "dead_slot_flags": dead_slot_flags,
        "suspicious": suspicious,
    }


def md_escape(s: str) -> str:
    return (s or "").replace("|", "\\|").replace("\n", " ")


def main():
    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    results = load_jsonl(RESULTS_PATH)
    by_method_meta = {item["method"]: item for item in manifest}
    by_key = {(r["mode"], r["method"], r["n"]): r for r in results}

    audits = {}
    for r in results:
        aud = audit_record(r, by_method_meta[r["method"]])
        audits[(r["mode"], r["method"], r["n"])] = aud

    AUDIT_JSON_PATH.write_text(
        json.dumps(
            [
                {
                    "mode": r["mode"],
                    "method": r["method"],
                    "n": r["n"],
                    "verdict": r["verdict"],
                    **audits[(r["mode"], r["method"], r["n"])],
                    "holes": [h.get("rendered") for h in r.get("holes", [])],
                    "helpers": r.get("helpers", []),
                }
                for r in results
                if r["verdict"] in ("GENERAL", "GENERAL_PRECOND")
            ],
            indent=2,
            ensure_ascii=False,
        ),
        encoding="utf-8",
    )

    lines = []
    a = lines.append
    a("# 2026-12-06 構造特化ベンチマークスイート実験レポート（50メソッド / 300実行）\n")
    a("## 1. 実験の目的・設定・厳密監査方針\n")
    a("- **目的**: 算術演算・複雑な bool 条件探索を排し、「ヒープ構造の張り替え・走査・境界条件・操作対応」という RefSyn の本質的強みと限界を 5 群 50 メソッドで徹底検証する。")
    a("- **主軸**: `passthrough`（`ESCHER_TS_FREE_PASSTHROUGH=1`, `/tmp/refsyn-passthrough-runner.mjs`）と `std` の完全対照（全 50 メソッド × `N=2, 3, 4` = 300 実行）。")
    a("- **予算設定**: `ESCHER_TS_MAX_COST=20`, `ESCHER_TS_TIMEOUT_MS=15000`（`passthrough`）/ `12000`（`std`）, `ESCHER_JS_MAX_OLD_SPACE_MB=4096`, `ESCHER_JS_PROCESS_TIMEOUT_MS=90000`, `max_workers=4`。")
    a("- **未見テスト自己検証**: `heldout_eval.mjs --self-test` にて全 50 メソッドの参照実装が `core`・`edge` 全テストを通過することを確認済み。")
    a("- **⚠️ 偽陽性排除のための厳密監査**: 未見テストを通過した **すべての `GENERAL` / `GENERAL_PRECOND` 解** について、実際の合成コード（rendered / JS）を走査し、`dec^k` ハック・引数スワップ・暗黙コンポーネント（`leInt`, `trueConst`, `falseConst`, `loadInt`）の悪用・非一般化分岐を検査した。\n")

    # Summary matrix
    a("## 2. 全体サマリー（Raw 判定 vs 厳密監査後 True GENERAL）\n")
    a(f"- **総実行数**: **{len(results)} 回**（50 メソッド × `N=2, 3, 4` × `{{passthrough, std}}`）\n")
    a("| Mode | N | Total | GENERAL (Raw) | **True GEN (Sem. Valid)** | Clean GEN | DeadSlotSub | FalsePos | PRECOND | OVERFIT | SYNTH_FAIL | CORE_REJECT | Sem. GEN率 | GEN+PRE率 |")
    a("|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|")
    for mode in ("passthrough", "std"):
        for n in (2, 3, 4):
            grp = [by_key[(mode, m["method"], n)] for m in manifest if (mode, m["method"], n) in by_key]
            tot = len(grp)
            cnt = Counter(r["verdict"] for r in grp)
            clean_gen = sum(1 for r in grp if audits[(mode, r["method"], n)]["audited_verdict"] == "GENERAL")
            dead_sub = sum(1 for r in grp if audits[(mode, r["method"], n)]["audited_verdict"] == "VALID_DEAD_SLOT_SUB")
            true_gen = clean_gen + dead_sub
            fp = cnt["GENERAL"] - true_gen
            gp = cnt["GENERAL_PRECOND"]
            ov = cnt["OVERFIT"]
            sf = cnt["SYNTH_FAIL"]
            cr = cnt["CORE_REJECT"]
            a(f"| {mode} | {n} | {tot} | {cnt['GENERAL']} | **{true_gen}** | {clean_gen} | {dead_sub} | {fp} | {gp} | {ov} | {sf} | {cr} | {100*true_gen/tot:.1f}% | {100*(true_gen+gp)/tot:.1f}% |")
    a("")

    # Per-method best comparison
    summary = []
    for item in manifest:
        m = item["method"]
        pt_runs = [by_key[("passthrough", m, n)] for n in (2, 3, 4) if ("passthrough", m, n) in by_key]
        std_runs = [by_key[("std", m, n)] for n in (2, 3, 4) if ("std", m, n) in by_key]
        summary.append({
            "item": item,
            "pt_best": best_record(pt_runs),
            "std_best": best_record(std_runs),
            "any_best": best_record(pt_runs + std_runs),
        })

    # Family breakdown
    a("## 3. 5群別成績（50/50 対照, `N<=4` Best）\n")
    a("| 群 | 件数 | std(N=2) GEN | std(N<=4) GEN (PRE込) | pt(N=2) GEN | pt(N=3) GEN | pt(N<=4) True GEN (PRE込) | Combined True GEN (PRE込) |")
    a("|---|---:|---:|---:|---:|---:|---:|---:|")
    fam_groups = defaultdict(list)
    for row in summary:
        fam_groups[row["item"]["family"]].append(row)

    def is_true_gen(r):
        return r is not None and audits[(r["mode"], r["method"], r["n"])]["audited_verdict"] in ("GENERAL", "VALID_DEAD_SLOT_SUB")

    def is_gen_or_pre(r):
        return r is not None and audits[(r["mode"], r["method"], r["n"])]["audited_verdict"] in ("GENERAL", "VALID_DEAD_SLOT_SUB", "GENERAL_PRECOND")

    for fam in sorted(fam_groups):
        grp = fam_groups[fam]
        k = len(grp)
        s2 = sum(1 for row in grp if is_true_gen(by_key.get(("std", row["item"]["method"], 2))))
        sb = sum(1 for row in grp if is_true_gen(row["std_best"]))
        sbp = sum(1 for row in grp if is_gen_or_pre(row["std_best"]))
        p2 = sum(1 for row in grp if is_true_gen(by_key.get(("passthrough", row["item"]["method"], 2))))
        p3 = sum(1 for row in grp if is_true_gen(by_key.get(("passthrough", row["item"]["method"], 3))))
        pb = sum(1 for row in grp if is_true_gen(row["pt_best"]))
        pbp = sum(1 for row in grp if is_gen_or_pre(row["pt_best"]))
        cb = sum(1 for row in grp if is_true_gen(row["any_best"]))
        cbp = sum(1 for row in grp if is_gen_or_pre(row["any_best"]))
        a(f"| `{fam}` | {k} | {s2}/{k} | {sb}/{k} ({sbp}/{k}) | {p2}/{k} | {p3}/{k} | {pb}/{k} ({pbp}/{k}) | {cb}/{k} ({cbp}/{k}) |")

    k = len(summary)
    s2 = sum(1 for row in summary if is_true_gen(by_key.get(("std", row["item"]["method"], 2))))
    sb = sum(1 for row in summary if is_true_gen(row["std_best"]))
    sbp = sum(1 for row in summary if is_gen_or_pre(row["std_best"]))
    p2 = sum(1 for row in summary if is_true_gen(by_key.get(("passthrough", row["item"]["method"], 2))))
    p3 = sum(1 for row in summary if is_true_gen(by_key.get(("passthrough", row["item"]["method"], 3))))
    pb = sum(1 for row in summary if is_true_gen(row["pt_best"]))
    pbp = sum(1 for row in summary if is_gen_or_pre(row["pt_best"]))
    cb = sum(1 for row in summary if is_true_gen(row["any_best"]))
    cbp = sum(1 for row in summary if is_gen_or_pre(row["any_best"]))
    a(f"| **TOTAL** | **{k}** | **{s2}/{k}** | **{sb}/{k} ({sbp}/{k})** | **{p2}/{k}** | **{p3}/{k}** | **{pb}/{k} ({pbp}/{k})** | **{cb}/{k} ({cbp}/{k})** |\n")

    # Code audit findings
    a("## 4. 全 `GENERAL` / `GENERAL_PRECOND` 解の厳密コード監査結果\n")
    gen_runs = [r for r in results if r["verdict"] in ("GENERAL", "GENERAL_PRECOND")]
    flagged_runs = [r for r in gen_runs if audits[(r["mode"], r["method"], r["n"])]["flags"]]
    false_pos_runs = [r for r in gen_runs if audits[(r["mode"], r["method"], r["n"])]["audited_verdict"] == "FALSE_POS_GENERAL"]
    a(f"- 検査対象: **`GENERAL` / `GENERAL_PRECOND` 全 {len(gen_runs)} 実行**。")
    a(f"- **偽陽性 (`FALSE_POS_GENERAL`)**: **{len(false_pos_runs)} 件**。")
    a(f"- **注意フラグ検出 (`flags` 非空、正当な基底/暗黙読取含む)**: **{len(flagged_runs)} 件**。\n")
    if flagged_runs:
        a("| Mode | Method | N | Raw | Audited | 監査フラグ | 問題コード抜粋 |")
        a("|---|---|---:|---|---|---|---|")
        for r in flagged_runs:
            aud = audits[(r["mode"], r["method"], r["n"])]
            snippet = " / ".join((h.get("rendered") or "").replace("\n", " ") for h in r["holes"] if h.get("recursive") or "dec(" in (h.get("rendered") or "") or "leInt" in (h.get("rendered") or "") or "loadInt" in (h.get("rendered") or ""))
            a(f"| {r['mode']} | `{r['method']}` | {r['n']} | {r['verdict']} | **{aud['audited_verdict']}** | {md_escape('; '.join(aud['flags']))} | `{md_escape(snippet[:140])}` |")
    else:
        a("- すべての `GENERAL` / `GENERAL_PRECOND` 解で `dec^k` ハック・引数スワップ・偽陽性分岐は **0 件** でした。\n")
    a("")

    # Implicit component scan across ALL runs
    a("## 5. 暗黙注入コンポーネント（`leInt`, `trueConst`, `falseConst`, `loadInt`）出現監査\n")
    a("| Component | 全300実行出現数 | GEN/PRECOND内出現 | OVERFIT内出現 | 代表例 |")
    a("|---|---:|---:|---:|---|")
    for comp in IMPLICIT_COMPONENTS:
        tot_c, gen_c, ov_c = 0, 0, 0
        exs = []
        for r in results:
            txt = "\n".join(h.get("rendered") or "" for h in r.get("holes", []))
            if re.search(rf"\b{comp}\b", txt):
                tot_c += 1
                if r["verdict"] in ("GENERAL", "GENERAL_PRECOND"):
                    gen_c += 1
                elif r["verdict"] == "OVERFIT":
                    ov_c += 1
                if len(exs) < 5:
                    exs.append(f"`{r['method']}`({r['mode']},N={r['n']},{VERDICT_SHORT[r['verdict']]})")
        a(f"| `{comp}` | {tot_c} | {gen_c} | {ov_c} | {', '.join(exs) if exs else '-'} |")
    a("")

    # Scaling transitions
    a("## 6. 実演数 N スケーリング推移 (`N=2 → 3 → 4`)\n")
    for mode in ("passthrough", "std"):
        trans = Counter()
        for item in manifest:
            m = item["method"]
            seq = " → ".join(VERDICT_SHORT[by_key.get((mode, m, n), {}).get("verdict")] for n in (2, 3, 4))
            trans[seq] += 1
        a(f"### `{mode}` 推移\n")
        a("| 推移 (`N=2 → 3 → 4`) | 件数 |")
        a("|---|---:|")
        for seq, c in trans.most_common():
            a(f"| `{seq}` | {c} |")
        a("")

    pt_n2_wins = [
        item["method"]
        for item in manifest
        if is_true_gen(by_key.get(("passthrough", item["method"], 2)))
        and not is_true_gen(by_key.get(("std", item["method"], 2)))
    ]
    a(f"- **`N=2` で `passthrough` のみ True `GENERAL` に到達**: **{len(pt_n2_wins)} 件** -> {', '.join(f'`{m}`' for m in pt_n2_wins)}\n")

    # Full 50-method table with per-method insights
    a("## 7. 全50メソッド結果一覧と「検証対象・合成器について言える知見」\n")
    a("| # | 群 | Method | op | std N2 | std N3 | std N4 | pt N2 | pt N3 | pt N4 | 検証されている性質と合成器について言えること |")
    a("|---:|---|---|---:|---|---|---|---|---|---|---|")
    for idx, item in enumerate(manifest, 1):
        m = item["method"]
        cells = []
        for mode in ("std", "passthrough"):
            for n in (2, 3, 4):
                r = by_key.get((mode, m, n))
                if not r:
                    cells.append("-")
                    continue
                aud = audits[(mode, m, n)]
                sh = VERDICT_SHORT[r["verdict"]]
                if aud["audited_verdict"] == "FALSE_POS_GENERAL":
                    sh = "FP_GEN"
                elif aud["audited_verdict"] == "VALID_DEAD_SLOT_SUB":
                    sh = f"GEN*(R{r['rec_holes']})" if r["rec_holes"] > 0 else "GEN*"
                elif r["verdict"] in ("GENERAL", "GENERAL_PRECOND") and r["rec_holes"] > 0:
                    sh = f"{sh}(R{r['rec_holes']})"
                cells.append(sh)
        what, insight = METHOD_INSIGHTS.get(m, ("-", "-"))
        a(f"| {idx} | `{item['family']}` | `{m}` | {item['op_count']} | {cells[0]} | {cells[1]} | {cells[2]} | {cells[3]} | {cells[4]} | {cells[5]} | **検証**: {what}。**知見**: {insight} |")
    a("")

    # Selected code listings
    a("## 8. 代表合成コードと限界診断（詳細抜粋）\n")
    pick = [
        ("passthrough", "bt_rotateLeftRight", 3),
        ("passthrough", "pt_rotateLeft", 3),
        ("passthrough", "bt_detachLeftmost", 3),
        ("passthrough", "bt_rotateLeftAtLeftmostParent", 4),
        ("passthrough", "sll_swapValAt_ne", 3),
        ("passthrough", "dll_swapAdjacentAt", 3),
        ("passthrough", "dll_moveNodeToTail", 3),
        ("passthrough", "sll_insertAfterAt_targetFirst", 3),
        ("passthrough", "sll_insertAfterAt_createdFirst", 3),
        ("passthrough", "cdll_moveNodeToFront", 3),
        ("passthrough", "sll_spliceAfterAt_ge2", 3),
    ]
    for mode, m, n in pick:
        r = by_key.get((mode, m, n))
        if not r:
            continue
        a(f"### `{m}` (`{mode} N={n}`, {r['verdict']}, {r['elapsed_ms']}ms, rec={r['rec_holes']})\n")
        if r["composed_method_code"]:
            a("```js")
            a(r["composed_method_code"])
            for h in r["holes"]:
                if h.get("rendered"):
                    a(f"// {h['rendered'].replace(chr(10), ' ')}")
            a("```")
        if r.get("heldout_errors"):
            a(f"- 未見テスト失敗詳細: `{'; '.join(r['heldout_errors'])}`")
        if r.get("error"):
            a(f"- エラー詳細: `{r['error'][:240]}`")
        a("")

    REPORT_PATH.write_text("\n".join(lines), encoding="utf-8")
    print(f"Wrote {REPORT_PATH} and {AUDIT_JSON_PATH}")


if __name__ == "__main__":
    main()
