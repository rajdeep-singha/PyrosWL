// The pyros mark: two blocks and the joint that holds them. Drawn from ide/mark.py in the pyros repository; change it there.
const FACES = [
  ["#F9F2E8", "M1.63,5.47 L6.43,0.67 L14.35,0.67 L9.55,5.47 Z"],
  ["#80786E", "M9.55,5.47 L14.35,0.67 L14.35,7.40 Z"],
  ["#DAD0C2", "M1.63,5.47 L9.55,5.47 L9.55,13.39 L1.63,13.39 Z"],
  ["#FF5A2E", "M9.55,5.47 L22.37,10.61 L13.39,10.61 L10.61,13.39 L9.55,13.39 Z"],
  ["#655E55", "M22.37,18.53 L17.57,23.33 L9.65,23.33 L14.45,18.53 Z"],
  ["#A0968A", "M14.45,18.53 L9.65,23.33 L9.65,16.60 Z"],
  ["#DAD0C2", "M22.37,18.53 L14.45,18.53 L14.45,10.61 L22.37,10.61 Z"],
  ["#C93C15", "M14.45,18.53 L1.63,13.39 L10.61,13.39 L13.39,10.61 L14.45,10.61 Z"],
];

export function Mark({ size = 24 }: { size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" strokeWidth="0.05" strokeLinejoin="round">
      {FACES.map(([ink, d]) => <path key={d} fill={ink} stroke={ink} d={d} />)}
    </svg>
  );
}
