// Labels attached to points in the 3D scene. `at` is metres in the scene, `to` is the label's offset in pixels.
export const pins: { station: number; at: [number, number, number]; to: [number, number]; title: string; text: string; href?: string }[] = [
  { station: 0, at: [-0.75, 15.9, -2.2], to: [-120, -6], title: "Deployment", text: "Git, Vercel", href: "#deployment" },
  { station: 0, at: [5.7, 8.7, 5], to: [104, -34], title: "Interface", text: "Next.js, React", href: "#interface" },
  { station: 0, at: [5, 5.3, 3.9], to: [104, -14], title: "Server", text: "Node.js, Express", href: "#server" },
  { station: 0, at: [4.6, 1.9, 3.2], to: [104, 8], title: "Data", text: "PostgreSQL, MongoDB", href: "#data" },
  { station: 1, at: [-0.12, 8.36, -0.88], to: [96, -8], title: "Aman Kharwar", text: "Full stack developer" },
  { station: 2, at: [-0.3, 8.31, -1.65], to: [-70, -62], title: "The page", text: "What the visitor gets" },
  { station: 2, at: [0.5, 8.3, -1.55], to: [-20, -84], title: "The component", text: "The code that draws it" },
  { station: 3, at: [-0.62, 5.03, -2.1], to: [34, -126], title: "Routes", text: "One job for each address" },
  { station: 3, at: [0.62, 4.45, -2.1], to: [-90, 96], title: "Checks", text: "Wrong input stops here" },
  { station: 4, at: [-0.33, 1.27, 0.08], to: [-40, -110], title: "Tables", text: "Linked by keys" },
  { station: 4, at: [0.33, 1.27, 0.08], to: [30, 128], title: "Documents", text: "Shape can vary" },
  { station: 5, at: [-3.9, 1.14, 1.3], to: [-40, 120], title: "Production", text: "What everyone sees" },
  { station: 5, at: [-3.9, 1.3, 1.1], to: [-60, -150], title: "Preview", text: "One link for each change" },
];
