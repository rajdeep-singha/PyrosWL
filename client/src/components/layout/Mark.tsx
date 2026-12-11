// The pyros mark (two cubes), drawn from ide/mark.py: ON_DARK by default, ON_LIGHT with `light`.
export function Mark({ size = 24, light = false }: { size?: number; light?: boolean }) {
  const [top, side, ink] = light ? ["#7DD3FC", "#A5B4FC", "#090B0D"] : ["#436F84", "#576084", "#E9EDF2"];
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 22 22">
      <path fill={top} d="M2.19,4.33 L8.07,4.33 L11.01,1.38 L5.13,1.38 Z M19.81,17.67 L13.93,17.67 L10.99,20.62 L16.87,20.62 Z" />
      <path fill={side} d="M12.55,5.58 L12.55,1.70 L12.08,1.70 L9.46,4.33 Z M9.45,16.42 L9.45,20.30 L9.92,20.30 L12.54,17.67 Z" />
      <path fill={ink} fillRule="evenodd" d="M0.80,4.33 L0.80,12.90 L8.07,15.86 L8.07,22.00 L16.87,22.00 L21.20,17.67 L21.20,9.10 L13.93,6.14 L13.93,0.00 L5.13,0.00 Z M10.99,20.62 L13.93,17.67 L19.81,17.67 L16.87,20.62 Z M19.81,16.29 L13.93,16.29 L13.93,10.25 L19.81,10.25 Z M9.76,11.54 L9.46,11.23 L9.46,5.71 L17.22,8.87 L12.44,8.87 Z M12.08,1.70 L12.55,1.70 L12.55,5.58 L9.46,4.33 Z M4.78,13.13 L9.56,13.13 L12.24,10.46 L12.54,10.77 L12.54,16.29 Z M9.45,16.42 L12.54,17.67 L9.92,20.30 L9.45,20.30 Z M8.07,4.33 L2.19,4.33 L5.13,1.38 L11.01,1.38 Z M8.07,5.71 L8.07,11.75 L2.19,11.75 L2.19,5.71 Z" />
    </svg>
  );
}
