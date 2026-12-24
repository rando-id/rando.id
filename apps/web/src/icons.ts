// The icons the web app draws, made once from Holocron's Symbolset outlines. Each is a React component that takes the
// text colour; an icon next to a label is decorative, and one that stands alone needs a `title`.
import { makeIcon } from "@theholocron/icon-component";
import { Left as LeftOutline, Plus as PlusOutline, Star as StarOutline } from "@theholocron/symbolset-icons/standard";

export const Left = makeIcon("left", LeftOutline);
export const Plus = makeIcon("plus", PlusOutline);
export const Star = makeIcon("star", StarOutline);
