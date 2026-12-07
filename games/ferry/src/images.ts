import martial from "./assets/martial.webp?inline";
import poses from "./assets/skill-poses.webp?inline";
import ascent from "./assets/ascent.webp?inline";
import roster from "./assets/roster.webp?inline";
import moss from "./assets/moss.webp?inline";
import cargo from "./assets/cargo.webp?inline";
import cast from "./assets/cast.webp?inline";
import loot from "./assets/loot.webp?inline";
import journey from "./assets/journey.webp?inline";
import port from "./assets/ferry-harbor.webp?inline";
import pier from "./assets/pier.webp?inline";
import couriers from "./assets/couriers.webp?inline";
import tidefolk from "./assets/tidefolk.webp?inline";
function bitmap(url: string) {
  const image = new Image();
  image.src = url;
  return image;
}
export const images = {
  martial:bitmap(martial),
  poses: bitmap(poses),
  ascent: bitmap(ascent),
  roster: bitmap(roster),
  moss: bitmap(moss),
  cargo: bitmap(cargo),
  cast: bitmap(cast),
  loot: bitmap(loot),
  journey: bitmap(journey),
  port: bitmap(port),
  pier: bitmap(pier),
  heroes: bitmap(couriers),
  foes: bitmap(tidefolk),
};
export const ready = Promise.all(
  Object.values(images).map((image) => image.decode()),
);
