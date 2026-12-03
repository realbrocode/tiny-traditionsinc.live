import { Character } from '../cast/Character';

const QR = [
  '1111111010111111', '1000001001100001', '1011101011101101', '1011101000101101', '1000001010100001', '1111111010111111',
  '0000000011000000', '1101011100110110', '0110100101011001', '1011011010110101', '0000000010010110', '1111111001101011',
  '1000001011010010', '1011101000111101', '1000001010010101', '1111111011101011',
];

/**
 * A 15-second looping "what happens on the TV" preview, in pure CSS (no video to download).
 * The screen is decorative (the figure carries the description), so its words are drawn from
 * data-t via ::before: contrast checkers would otherwise sample them mid-fade.
 */
export function TvPreview() {
  return (
    <figure className="tvp" aria-label="Preview: scan the QR code on your printable, roll on the TV, phones vote, everyone unwraps.">
      <div className="tvp-tv">
        <div className="tvp-screen" aria-hidden="true">
          <div className="tvp-sky" />

          <div className="tvp-scene s1">
            <div className="tvp-paper">
              <b data-t="Roll & Swap" />
              <svg viewBox="0 0 16 16" className="tvp-qr">{QR.flatMap((row, y) => [...row].map((c, x) => c === '1' ? <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" /> : null))}</svg>
              <small data-t="Scan me!" />
            </div>
            <div className="tvp-phone scan"><span className="frame" /></div>
            <span className="tvp-cap" data-t="1. Scan the printable" />
          </div>

          <div className="tvp-scene s2">
            <div className="tvp-die"><i /><i /><i /><i /><i /><i /></div>
            <span className="tvp-cap" data-t="2. Roll on the TV" />
          </div>

          <div className="tvp-scene s3">
            <div className="tvp-card">
              <span className="peek"><Character name="santa" mood="still" /></span>
              <small data-t="Round 1 · Santa says" />
              <b data-t="Swap gifts with the person on your left!" />
            </div>
            <span className="tvp-cap" data-t="3. The TV reads the rules" />
          </div>

          <div className="tvp-scene s4">
            <div className="tvp-phones">
              {(['elf', 'penguin', 'gingerbread'] as const).map((n, i) => (
                <div className="tvp-phone vote" key={n} style={{ ['--i' as string]: i }}>
                  <span className="av"><Character name={n} mood="still" /></span>
                  <span className="btn" />
                </div>
              ))}
            </div>
            <div className="tvp-bars"><span style={{ ['--w' as string]: '90%' }} /><span style={{ ['--w' as string]: '55%' }} /><span style={{ ['--w' as string]: '30%' }} /></div>
            <span className="tvp-cap" data-t="4. Phones vote and play" />
          </div>

          <div className="tvp-scene s5">
            <b className="tvp-big" data-t="Unwrap!" />
            <div className="tvp-cast">{(['gift', 'santa', 'snowman', 'star'] as const).map((n) => <Character key={n} name={n} mood="still" />)}</div>
            <div className="tvp-confetti">{Array.from({ length: 18 }, (_, i) => <i key={i} style={{ ['--x' as string]: `${(i * 37) % 100}%`, ['--d' as string]: `${(i % 6) * 0.12}s` }} />)}</div>
          </div>
        </div>
      </div>
      <span className="tvp-stand" aria-hidden="true" />
    </figure>
  );
}
