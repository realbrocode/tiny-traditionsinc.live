import Link from 'next/link';

export function Logo({ live = true, href = '/' }: { live?: boolean; href?: string }) {
  return (
    <Link href={href} className="logo" aria-label={`tiny traditions${live ? ' LIVE' : ''} home`}>
      <span className="tile" aria-hidden="true" />
      <span>tiny traditions</span>
      {live && <span className="live">LIVE</span>}
    </Link>
  );
}
