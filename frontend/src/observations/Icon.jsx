export default function Icon({ name, className = 'h-4 w-4' }) {
  const common = {
    className,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.75,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
  };
  switch (name) {
    case 'bolt':
      return (<svg {...common}><path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z" /></svg>);
    case 'wind':
      return (<svg {...common}><path d="M3 8h11a3 3 0 1 0-3-3" /><path d="M3 16h15a3 3 0 1 1-3 3" /><path d="M3 12h7" /></svg>);
    case 'atom':
      return (<svg {...common}><circle cx="12" cy="12" r="1.5" /><ellipse cx="12" cy="12" rx="10" ry="4.5" /><ellipse cx="12" cy="12" rx="10" ry="4.5" transform="rotate(60 12 12)" /><ellipse cx="12" cy="12" rx="10" ry="4.5" transform="rotate(120 12 12)" /></svg>);
    case 'xray':
      return (<svg {...common}><path d="M12 2v20" /><path d="M5 6c4 3 10 3 14 0" /><path d="M5 18c4-3 10-3 14 0" /></svg>);
    case 'info':
      return (<svg {...common}><circle cx="12" cy="12" r="9" /><path d="M12 16v-4" /><path d="M12 8h.01" /></svg>);
    default:
      return null;
  }
}