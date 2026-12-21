// The image imports' types (`import logo from "...png"` has `src`, `width`, `height`). Next writes the same reference into
// `next-env.d.ts`, which is generated and untracked, so a fresh checkout would not have it: ESLint's type-aware rules then
// fail the first commit. A `postinstall` that ran `next typegen` fixed that and broke the Vercel build (#646).
/// <reference types="next/image-types/global" />
