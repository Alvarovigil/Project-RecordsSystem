/**
 * Los iconos de lo que se le hace a un disco, en sus menús. Todos del mismo
 * tamaño y con el mismo trazo: son órdenes, no cosas, y las miniaturas se
 * quedan para los racks.
 */
function Icon({ children }: { children: React.ReactNode }) {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 18 18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {children}
    </svg>
  );
}

const HEART = "M9 15.2S2.4 11.3 2.4 6.9a3.4 3.4 0 0 1 6.6-1.2 3.4 3.4 0 0 1 6.6 1.2c0 4.4-6.6 8.3-6.6 8.3Z";

export const RackIcon = () => (
  <Icon>
    <path d="M2.9 5h12.2l-1 9a.8.8 0 0 1-.8.7H4.7a.8.8 0 0 1-.8-.7L2.9 5ZM7.1 8h3.8" />
  </Icon>
);
export const SleeveIcon = () => (
  <Icon>
    <path d="M2.8 2.8h12.4v12.4H2.8zM2.8 12l3.6-3.6 3.5 3.5 1.9-1.9 3.4 3.4" />
    <circle cx="11.6" cy="6.3" r="1.1" />
  </Icon>
);
export const DiscIcon = () => (
  <Icon>
    <circle cx="9" cy="9" r="6.6" />
    <circle cx="9" cy="9" r="2.1" />
  </Icon>
);
export const OwnIcon = () => (
  <Icon>
    <path d="M3.4 9.5 7 13.1l7.6-8" />
  </Icon>
);
export const AddIcon = () => (
  <Icon>
    <path d="M9 3.4v11.2M3.4 9h11.2" />
  </Icon>
);
export const WishIcon = () => (
  <Icon>
    <path d={HEART} />
  </Icon>
);
export const TrashIcon = () => (
  <Icon>
    <path d="M3.6 5.2h10.8M7.2 5.2V3.6h3.6v1.6M5 5.2l.7 9.2h6.6l.7-9.2" />
  </Icon>
);
export const BackIcon = () => (
  <Icon>
    <path d="M10.9 4 6 9l4.9 5" />
  </Icon>
);
