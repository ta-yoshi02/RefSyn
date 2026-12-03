# Recordings checked by `cargo test`

Each directory is one request recorded from Kanon and what `tests/recorded_stage_tests.rs`
expects of it; adding a directory adds a case without code. A directory that lacks a required
file fails the test instead of being skipped.

- `request.json`: the request Kanon sent (copied from `docs/evaluation_cases/reruns/`).
- `expected.json`: values the stages must give, by key: `read`, `graphs`, `template`,
  `problems` (results before synthesis), `validation` (whole-method validation) and
  `comparison` (agreement with the reference). A key that is left out is not checked. Every
  value given must appear at the same path; objects may have more keys, arrays must match in
  length. A stage that fails gives `{"error": ...}`; the later stages, synthesis included, are
  not run.
- `reference.mjs` (optional): the reference implementation and inputs for
  `scripts/compare_with_reference.mjs`; required when `comparison` is expected.

`insert` expects some of the paper's intermediate results (A..C are main-new1..3, D is
__temp1): the arguments, every write list, the vertices of the first and third graphs, the
correspondence, each hole's outputs and the outputs each PBE task is checked against. The
inputs of the PBE tasks are not given here; `paper_pipeline_tests` checks them on its fixture.
The other cases give only validation and comparison.

`rotateRight` is expected to agree with a right rotation on all 12 inputs. With `nthNextRef` as the
only traversal component its holes are `this`, `this.left.right` and `this.left`. It used to be
expected to differ on 8 of 12 inputs, the overfitting found in
`docs/evaluation_cases/reruns/2026-10-15-rotate-right-4demos-494d6d4`.

`append` and `popBack` check validation only: the method fits the recorded demonstrations. With
`nthNextRef` as the only traversal component (`last_ptr` and `penultimateRef` removed), these
recordings no longer give a general method, so agreement with the reference is no longer part of
what they check. Their reference comparisons on 2026-11-19 (the `reference.mjs` inputs):

| Recording | Demonstrations | Hole | Reference |
| --- | --- | --- | --- |
| `append` | lengths 2, 3, 4 | `isNull(nthNext(this, 2)) ? this.next : rec(this.next)` | 12/15; throws on the three one-node lists |
| `popBack` | lengths 4, 3 | `nthNext(this, 3) === null ? this.next : nthNext(this, 2)` (no recursion) | 3/12; wrong on lengths 2, 5 and 8 |

With `last_ptr` and `penultimateRef` both agreed on all inputs. Generalization from these
recordings alone has not been recovered; dropping the comparison narrows what passing means here. The same recordings followed by one
generated demonstration on a shorter list are compared with the reference in `../generated/`.
