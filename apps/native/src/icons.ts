// The icons the native app draws, made once from Holocron's Symbolset outlines (the same three the web app uses in
// apps/web/src/icons.ts). Each is a react-native-svg component: `size` defaults to 24, `color` sets the colour, and an
// icon is hidden from assistive technology unless it has a `title` (or `accessibilityLabel`).
import { makeIcon } from "@theholocron/icon-component/native";
import { Left as LeftOutline, Plus as PlusOutline, Star as StarOutline } from "@theholocron/symbolset-icons/standard";

export const Left = makeIcon("left", LeftOutline);
export const Plus = makeIcon("plus", PlusOutline);
export const Star = makeIcon("star", StarOutline);
