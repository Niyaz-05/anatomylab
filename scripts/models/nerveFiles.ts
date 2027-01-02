/**
 * The files of the brain and of the nerves. Release 3.0 has the brain, which fits
 * our skull; the inferior frontal gyrus, the nerves of the eye socket and a part
 * of the dura mater are in release 4.0 only. Neither has a spinal cord or any
 * other nerve (docs/PHASE_10_PLAN.md, section 1).
 */
const BRAIN_PARTS =
  /brain|gyrus|gyri|cerebell|thalam|(?:lateral|third|fourth) ventricle|pons|midbrain|medulla|spinal cord|nucleus|callosum|optic|matter|fornix|hippocamp|amygdal|pituitary|putamen|pallid|insula|peduncle|collicul|pineal|lobule|cerebral|chiasm|stria|occipital lobe|internal capsule|septum pellucidum|anterior commissure/i;
const NOT_BRAIN = /artery|vein|muscle|bone|temporoparietalis/i;

/** Whether a part of release 3.0 belongs to the brain, by its name. */
export const isBrainPart = (name: string): boolean =>
  BRAIN_PARTS.test(name) && !NOT_BRAIN.test(name);

/** Whether a file of release 4.0 is needed, by the names of everything it belongs to. */
export const isNerveFile = (names: readonly string[]): boolean =>
  names.some((name) =>
    /nerve|ciliary ganglion|^inferior frontal gyrus$|^region of dura mater$/.test(name),
  );
