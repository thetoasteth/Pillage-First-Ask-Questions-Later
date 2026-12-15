import type { SVGProps } from 'react';

type VillageMergeEmblemProps = SVGProps<SVGSVGElement> & {
  value: number;
};

/**
 * Bold, crisp ivory/white stylized medieval emblems crafted to sit cleanly
 * on rich, solid enamel-colored 2048 tiles across both light and dark themes.
 * Uses pure solid ivory + subtle translucent depth layers (no harsh black outlines).
 */
export const VillageMergeEmblem = ({
  value,
  className,
  ...props
}: VillageMergeEmblemProps) => {
  const commonProps: SVGProps<SVGSVGElement> = {
    viewBox: '0 0 64 64',
    fill: 'none',
    xmlns: 'http://www.w3.org/2000/svg',
    'aria-hidden': true,
    className,
    ...props,
  };

  switch (value) {
    // 2: Bold stylized wheat stem
    case 2:
      return (
        <svg
          aria-hidden="true"
          {...commonProps}
        >
          {/* Leaf blades */}
          <path
            d="M27 46C17 44 12 38 10 30C18 31 24 36 28 42Z"
            fill="#FFFDF7"
            fillOpacity="0.72"
          />
          <path
            d="M35 48C45 46 51 40 54 32C46 33 40 38 36 44Z"
            fill="#FFFDF7"
            fillOpacity="0.72"
          />
          {/* Stem */}
          <path
            d="M17 55C24 45 33 32 45 14"
            stroke="#FFFDF7"
            strokeWidth="4.2"
            strokeLinecap="round"
          />
          {/* Plump wheat kernels */}
          <ellipse
            cx="46"
            cy="13"
            rx="4.8"
            ry="7.6"
            transform="rotate(30 46 13)"
            fill="#FFFDF7"
          />
          <ellipse
            cx="36"
            cy="17"
            rx="4.5"
            ry="7"
            transform="rotate(-14 36 17)"
            fill="#FFFDF7"
          />
          <ellipse
            cx="47"
            cy="24"
            rx="4.5"
            ry="7"
            transform="rotate(64 47 24)"
            fill="#FFFDF7"
            fillOpacity="0.9"
          />
          <ellipse
            cx="30"
            cy="26"
            rx="4.5"
            ry="7"
            transform="rotate(-14 30 26)"
            fill="#FFFDF7"
          />
          <ellipse
            cx="41"
            cy="33"
            rx="4.5"
            ry="7"
            transform="rotate(64 41 33)"
            fill="#FFFDF7"
            fillOpacity="0.9"
          />
          <ellipse
            cx="25"
            cy="35"
            rx="4.2"
            ry="6.6"
            transform="rotate(-14 25 35)"
            fill="#FFFDF7"
          />
          <ellipse
            cx="35"
            cy="41"
            rx="4.2"
            ry="6.6"
            transform="rotate(64 35 41)"
            fill="#FFFDF7"
            fillOpacity="0.9"
          />
        </svg>
      );

    // 4: Bold stylized forest pines (Wood)
    case 4:
      return (
        <svg
          aria-hidden="true"
          {...commonProps}
        >
          {/* Companion pine behind right */}
          <path
            d="M44 19L55 34H49L57 46H32L40 34H34L44 19Z"
            fill="#FFFDF7"
            fillOpacity="0.62"
          />
          <rect
            x="41.5"
            y="45"
            width="5"
            height="9"
            rx="1.5"
            fill="#FFFDF7"
            fillOpacity="0.62"
          />
          {/* Main bold layered pine */}
          <path
            d="M27 10L39 25H33L43 37H36L46 48H8L18 37H11L21 25H15L27 10Z"
            fill="#FFFDF7"
          />
          {/* Sturdy trunk */}
          <rect
            x="23.5"
            y="47"
            width="7"
            height="9"
            rx="2"
            fill="#FFFDF7"
          />
          {/* Subtle woodcut highlight notch */}
          <path
            d="M27 18V45"
            stroke="currentColor"
            strokeOpacity="0.18"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </svg>
      );

    // 8: Bold stacked clay bricks
    case 8:
      return (
        <svg
          aria-hidden="true"
          {...commonProps}
        >
          <rect
            x="7"
            y="38"
            width="23"
            height="13"
            rx="3"
            fill="#FFFDF7"
            fillOpacity="0.88"
          />
          <rect
            x="34"
            y="38"
            width="23"
            height="13"
            rx="3"
            fill="#FFFDF7"
            fillOpacity="0.76"
          />
          <rect
            x="19"
            y="23"
            width="26"
            height="13"
            rx="3"
            fill="#FFFDF7"
          />
          <path
            d="M19 13L42 10L45 19L22 22L19 13Z"
            fill="#FFFDF7"
            fillOpacity="0.92"
          />
        </svg>
      );

    // 16: Bold forged iron ingots
    case 16:
      return (
        <svg
          aria-hidden="true"
          {...commonProps}
        >
          {/* Top ingot */}
          <path
            d="M20 20H44L49 32H15L20 20Z"
            fill="#FFFDF7"
            fillOpacity="0.86"
          />
          <path
            d="M22 23H42L44 27H20L22 23Z"
            fill="currentColor"
            fillOpacity="0.16"
          />
          {/* Bottom left ingot */}
          <path
            d="M10 35H30L34 49H6L10 35Z"
            fill="#FFFDF7"
          />
          {/* Bottom right ingot */}
          <path
            d="M34 35H54L58 49H30L34 35Z"
            fill="#FFFDF7"
            fillOpacity="0.9"
          />
          {/* Forge glint */}
          <path
            d="M50 9L52 14L57 16L52 18L50 23L48 18L43 16L48 14L50 9Z"
            fill="#FFFDF7"
          />
        </svg>
      );

    // 32: Granary — plump tied grain sack
    case 32:
      return (
        <svg
          aria-hidden="true"
          {...commonProps}
        >
          <path
            d="M23 12L28 19H36L41 12L36 10L32 13L28 10L23 12Z"
            fill="#FFFDF7"
            fillOpacity="0.86"
          />
          <rect
            x="22"
            y="18"
            width="20"
            height="4.5"
            rx="2.2"
            fill="#FFFDF7"
          />
          <path
            d="M23 24C14 28 11 38 14 47C16 52 22 54 32 54C42 54 48 52 50 47C53 38 50 28 41 24H23Z"
            fill="#FFFDF7"
          />
          {/* Embossed wheat chevron inside sack */}
          <path
            d="M32 30V47M26 35L32 39L38 35M26 41L32 45L38 41"
            stroke="currentColor"
            strokeOpacity="0.35"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    // 64: Warehouse — banded supply chest
    case 64:
      return (
        <svg
          aria-hidden="true"
          {...commonProps}
        >
          {/* Lid */}
          <path
            d="M11 24C11 17 16 14 23 14H41C48 14 53 17 53 24V27H11V24Z"
            fill="#FFFDF7"
            fillOpacity="0.85"
          />
          {/* Body */}
          <rect
            x="11"
            y="30"
            width="42"
            height="21"
            rx="4"
            fill="#FFFDF7"
          />
          {/* Band cutouts */}
          <rect
            x="18"
            y="14"
            width="4.5"
            height="37"
            fill="currentColor"
            fillOpacity="0.22"
          />
          <rect
            x="41.5"
            y="14"
            width="4.5"
            height="37"
            fill="currentColor"
            fillOpacity="0.22"
          />
          {/* Center lock */}
          <rect
            x="27.5"
            y="24"
            width="9"
            height="12"
            rx="2.5"
            fill="#FFFDF7"
            stroke="currentColor"
            strokeOpacity="0.28"
            strokeWidth="2.5"
          />
        </svg>
      );

    // 128: Marketplace — awning stall & coins
    case 128:
      return (
        <svg
          aria-hidden="true"
          {...commonProps}
        >
          {/* Awning */}
          <path
            d="M8 26L14 13H50L56 26C56 29 53 31 50 31C47 31 45 29 44 27C43 29 41 31 38 31C35 31 33 29 32 27C31 29 29 31 26 31C23 31 21 29 20 27C19 29 17 31 14 31C11 31 8 29 8 26Z"
            fill="#FFFDF7"
          />
          {/* Awning stripe cutouts */}
          <path
            d="M22 13L20 26M32 13V26M42 13L44 26"
            stroke="currentColor"
            strokeOpacity="0.24"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          {/* Pillars */}
          <rect
            x="14"
            y="31"
            width="5"
            height="11"
            fill="#FFFDF7"
            fillOpacity="0.82"
          />
          <rect
            x="45"
            y="31"
            width="5"
            height="11"
            fill="#FFFDF7"
            fillOpacity="0.82"
          />
          {/* Counter */}
          <rect
            x="10"
            y="41"
            width="44"
            height="11"
            rx="3"
            fill="#FFFDF7"
          />
          {/* Coins */}
          <circle
            cx="28"
            cy="37"
            r="4.5"
            fill="#FFFDF7"
            fillOpacity="0.85"
          />
          <circle
            cx="36"
            cy="35.5"
            r="5"
            fill="#FFFDF7"
          />
        </svg>
      );

    // 256: Barracks — crossed swords & heater shield
    case 256:
      return (
        <svg
          aria-hidden="true"
          {...commonProps}
        >
          {/* Crossed swords */}
          <path
            d="M12 12L52 52M52 12L12 52"
            stroke="#FFFDF7"
            strokeOpacity="0.72"
            strokeWidth="5.5"
            strokeLinecap="round"
          />
          {/* Heater shield */}
          <path
            d="M18 16H46V33C46 43 39 49 32 53C25 49 18 43 18 33V16Z"
            fill="#FFFDF7"
          />
          {/* Embossed chevron */}
          <path
            d="M23 31L32 23L41 31"
            stroke="currentColor"
            strokeOpacity="0.32"
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    // 512: Smithy — anvil & hammer
    case 512:
      return (
        <svg
          aria-hidden="true"
          {...commonProps}
        >
          {/* Hammer */}
          <path
            d="M35 15L47 27"
            stroke="#FFFDF7"
            strokeOpacity="0.8"
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          <rect
            x="22"
            y="10"
            width="16"
            height="10"
            rx="2.5"
            transform="rotate(-45 22 10)"
            fill="#FFFDF7"
          />
          {/* Sparks */}
          <circle
            cx="49"
            cy="14"
            r="3"
            fill="#FFFDF7"
          />
          <circle
            cx="54"
            cy="21"
            r="2"
            fill="#FFFDF7"
            fillOpacity="0.8"
          />
          {/* Anvil */}
          <path
            d="M8 32H55V38C50 40 46 42 44 46L48 52H15L20 45C16 42 11 39 8 32Z"
            fill="#FFFDF7"
          />
        </svg>
      );

    // 1024: Town Hall — royal heraldic banner
    case 1024:
      return (
        <svg
          aria-hidden="true"
          {...commonProps}
        >
          <path
            d="M12 13H52"
            stroke="#FFFDF7"
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          <path
            d="M17 17H47V42L32 54L17 42V17Z"
            fill="#FFFDF7"
          />
          <path
            d="M32 23L34.8 29.6L41.8 30.4L36.5 35.1L38.1 42L32 38.4L25.9 42L27.5 35.1L22.2 30.4L29.2 29.6L32 23Z"
            fill="currentColor"
            fillOpacity="0.32"
          />
        </svg>
      );

    // 2048: Main Building — castle keep
    case 2048:
      return (
        <svg
          aria-hidden="true"
          {...commonProps}
        >
          {/* Flag */}
          <path
            d="M32 7V17"
            stroke="#FFFDF7"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <path
            d="M32 8L45 12L32 16V8Z"
            fill="#FFFDF7"
          />
          {/* Keep silhouette */}
          <path
            d="M10 25H16V29H20V25H23V16H27V20H30V16H34V20H37V16H41V25H44V29H48V25H54V53H10V25Z"
            fill="#FFFDF7"
          />
          {/* Gatehouse arch cutout */}
          <path
            d="M26 53V41C26 37.7 28.7 35 32 35C35.3 35 38 37.7 38 41V53H26Z"
            fill="currentColor"
            fillOpacity="0.34"
          />
          {/* Tower window */}
          <rect
            x="30"
            y="25"
            width="4"
            height="5.5"
            rx="2"
            fill="currentColor"
            fillOpacity="0.34"
          />
        </svg>
      );

    // 4096: Hero's Mansion — plumed knight helm
    case 4096:
      return (
        <svg
          aria-hidden="true"
          {...commonProps}
        >
          {/* Plume */}
          <path
            d="M30 15C35 7 47 8 53 17C46 17 41 19 38 24Z"
            fill="#FFFDF7"
            fillOpacity="0.8"
          />
          {/* Helm */}
          <path
            d="M16 32C16 20 23 14 32 14C41 14 48 20 48 32V46L32 54L16 46V32Z"
            fill="#FFFDF7"
          />
          {/* T-visor */}
          <path
            d="M21 31H43V36H34.5V48H29.5V36H21V31Z"
            fill="currentColor"
            fillOpacity="0.35"
          />
        </svg>
      );

    // 8192+: Treasury — royal crown
    default:
      return (
        <svg
          aria-hidden="true"
          {...commonProps}
        >
          <path
            d="M10 43L14 19L25 31L32 14L39 31L50 19L54 43H10Z"
            fill="#FFFDF7"
          />
          <rect
            x="10"
            y="45"
            width="44"
            height="8"
            rx="3"
            fill="#FFFDF7"
            fillOpacity="0.9"
          />
          <circle
            cx="32"
            cy="35"
            r="3.8"
            fill="currentColor"
            fillOpacity="0.3"
          />
          <circle
            cx="14"
            cy="16"
            r="3"
            fill="#FFFDF7"
          />
          <circle
            cx="32"
            cy="11"
            r="3.4"
            fill="#FFFDF7"
          />
          <circle
            cx="50"
            cy="16"
            r="3"
            fill="#FFFDF7"
          />
        </svg>
      );
  }
};
