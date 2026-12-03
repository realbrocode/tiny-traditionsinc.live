import { NightVillage } from './NightVillage';
import { Snow } from './Snow';
import { Sleigh } from './Sleigh';
import { Confetti } from './Confetti';

/** Everything behind the game: sky, village, snow, the occasional sleigh, confetti layer and film grain. */
export function Backdrop({ sleigh = true, hills = true }: { sleigh?: boolean; hills?: boolean }) {
  return (
    <>
      <NightVillage hills={hills} />
      <Snow />
      {sleigh && <Sleigh />}
      <Confetti />
      <div className="grain" aria-hidden="true" />
    </>
  );
}
