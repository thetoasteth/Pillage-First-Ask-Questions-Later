import type { SVGProps } from 'react';
import type { TavernDiceValue } from './tavern-types';

type TavernDiceFaceProps = SVGProps<SVGSVGElement> & {
  value: TavernDiceValue;
};

const PIP_POSITIONS: Record<TavernDiceValue, readonly [number, number][]> = {
  1: [[32, 32]],
  2: [
    [18, 18],
    [46, 46],
  ],
  3: [
    [18, 18],
    [32, 32],
    [46, 46],
  ],
  4: [
    [18, 18],
    [46, 18],
    [18, 46],
    [46, 46],
  ],
  5: [
    [18, 18],
    [46, 18],
    [32, 32],
    [18, 46],
    [46, 46],
  ],
  6: [
    [18, 16],
    [46, 16],
    [18, 32],
    [46, 32],
    [18, 48],
    [46, 48],
  ],
};

/**
 * Crisp carved bone/ivory medieval tavern die face.
 * Uses a classic crimson single pip on the 1 face and deep umber pips on 2-6.
 */
export const TavernDiceFace = ({
  value,
  className,
  ...props
}: TavernDiceFaceProps) => {
  const pips = PIP_POSITIONS[value];
  const isOne = value === 1;

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <rect
        x="3"
        y="3"
        width="58"
        height="58"
        rx="12"
        fill="#FFFBF0"
        stroke="#CBB994"
        strokeWidth="2.5"
      />
      {/* Subtle carved inner face highlight */}
      <rect
        x="7"
        y="7"
        width="50"
        height="48"
        rx="9"
        fill="#FFFDF7"
      />
      {pips.map(([cx, cy]) => (
        <circle
          key={`${cx}-${cy}`}
          cx={cx}
          cy={cy}
          r={isOne ? 7.2 : 5.4}
          fill={isOne ? '#B63A4D' : '#2C2117'}
        />
      ))}
    </svg>
  );
};
