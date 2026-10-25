import type { Profile } from "../../api/client";
import { cx } from "../../components/app/ui";
import { paletteOf, paletteStyle } from "./personal";
import { stageFor } from "./stages";

/** The child's palette and the look for their age, as classes + inline variables (also used by popups). */
export function kidLook(p: Profile) {
  const stage = stageFor(p.age);
  const classes = cx("kid", stage.look !== "calm" && "kid-round", stage.look === "soft" && "kid-look-soft", stage.look === "calm" && "kid-look-calm");
  return { stage, classes, style: paletteStyle(p.kid_color), dark: !!paletteOf(p.kid_color).dark };
}
