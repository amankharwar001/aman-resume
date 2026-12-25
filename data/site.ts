// Everything personal on the site lives in this file.

export const person = {
  name: "Aman Kharwar",
  role: "Full stack developer",
  headline: "I build websites from the first screen to live deployment.",
  intro:
    "I'm Aman Kharwar, a full stack developer. I work with Next.js, React, Node.js, Strapi, PostgreSQL and MongoDB, and I handle the deployment too.",
  // Shown while he sits down and types in the 3D scene.
  // Words between *stars* stand out.
  bio: "I build *complete websites and web apps.* I *led a CRM* for a photography company, worked on a *learning management system* and moved a listing site from *WordPress to Next.js.*",
  // Leave a value empty ("") and it stays off the site.
  email: "amanwebdev13@gmail.com",
  phone: "+91 93159 98669",
  github: "", // https://github.com/your-username
  linkedin: "", // https://www.linkedin.com/in/your-username
  resume: "", // put resume.pdf in /public and write "/resume.pdf"
};

// The section above the projects. Its words turn black one by one as the page scrolls.
export const story = {
  title: "I'm Aman Kharwar, and building for the web is my passion.",
  text: "For more than two years I have been building and delivering websites, web apps and admin panels for real clients. I take care of the whole job: the screens, the server, the database and the day it goes live. I am punctual, and I stay with a project until it works the way it should. When something is new to me, I don't walk away from it. Give me a little time and I will learn it, build it and come back better than before.",
};

export type Project = {
  title: string;
  kind: string; // two or three words for the overview
  summary: string;
  image: string; // 1600x1000 picture or screenshot in /public/projects
  illustration?: boolean; // says the picture is not a real screenshot; delete it once you use one
  whole?: boolean; // shows a screenshot uncropped
  tone?: "walnut" | "slate" | "stone"; // set it to give the project a full-width section in that colour
  facts?: { label: string; text: string }[]; // for example "Made for", "Problem", "What I built"
  stack?: string[];
  parts?: { name: string; does: string }[]; // what is inside the product
  live?: string;
  code?: string;
  // Each of these adds a layer to "Take it apart" or a column under the project.
  views?: { name: string; image: string; illustration?: boolean }[]; // more screens, 1440x900
  routes?: { method: string; path: string; does: string }[];
  flow?: string[]; // the main path through the product, in a few words
  model?: { name: string; fields: string[] }[]; // main tables or collections; "x > y" marks a link
};

export const projects: Project[] = [
  {
    title: "Photo studio CRM",
    kind: "CRM, staff management",
    summary: "One system for a photography company's whole day: staff, shoots, clients, footage and editing.",
    image: "/projects/photograhy-studio.png",
    whole: true,
    tone: "walnut",
    facts: [
      { label: "My role", text: "Project lead in a team of two. I built everything except finance, which my teammate built." },
      { label: "How we worked", text: "We used AI tools alongside our own work, which let us deliver a large system quickly." },
      { label: "Result", text: "The company uses it for its daily work and is happy with it." },
    ],
    parts: [
      { name: "Staff", does: "Punch in, punch out, and who went on which shoot." },
      { name: "Tasks", does: "HR gives out work and sees whether it is done." },
      { name: "Client journey", does: "From a new lead to a managed client." },
      { name: "Data cards", does: "Which card holds the footage from a shoot, and who has it." },
      { name: "Post-production", does: "Who on the team edits what." },
      { name: "Roles and notifications", does: "Each person's role in the team, and a message when something needs them." },
      { name: "Finance", does: "Invoices and pricing. Built by my teammate." },
    ],
  },
  {
    title: "Learning management system",
    kind: "Web application",
    summary: "A company's own platform for courses, trainers and assignments.",
    image: "/projects/learning-management-system.png",
    whole: true,
    tone: "slate",
    facts: [
      { label: "My role", text: "Developer in a team of three to four, on a large project that ran for a long time." },
      { label: "Hardest part", text: "It was my first Strapi project. I spent about two weeks learning how Strapi works, then took on the system piece by piece." },
      { label: "Keeping it running", text: "The platform was already live, so I also dealt with traffic, faults on the VPS and regular backups." },
    ],
    flow: ["A trainer builds a course with their team", "The course waits for review", "An admin approves it, and the team gets a message", "The course goes live and is recommended to learners", "Learners watch the videos and take the assignment"],
    parts: [
      { name: "Becoming a trainer", does: "Anyone who wants to teach takes a test first." },
      { name: "Credits and payment", does: "Learners buy a course online or get one recommended to them." },
      { name: "Fair assignments", does: "Leaving the browser during an assignment is recorded." },
      { name: "Activity history", does: "Where each person spent their time and what they clicked." },
    ],
    stack: ["Strapi", "VPS hosting", "Online payments"],
  },
  {
    title: "Investor website",
    kind: "Website, admin panel",
    summary: "A place where investors meet people who are selling a company or raising money. The client's name stays private.",
    image: "/projects/investors.png",
    whole: true,
    tone: "stone",
    facts: [
      { label: "My role", text: "The only developer." },
      { label: "Problem", text: "The site I was given had a half-finished interface, with glitches all over the front end." },
      { label: "What I did", text: "I went through it piece by piece, wrote a report of every fault and handed it in. Then I worked through that list." },
    ],
    parts: [
      { name: "Investors", does: "Post what they are looking for and their budget." },
      { name: "Sellers and founders", does: "List a company or an idea for sale, or ask for funding." },
      { name: "Payments", does: "Razorpay and Stripe, in several currencies." },
      { name: "Admin panel", does: "Runs on Strapi." },
    ],
    stack: ["Strapi", "Razorpay", "Stripe"],
  },
  {
    title: "Travel agency website",
    kind: "Website, admin panel",
    summary: "A travel agency's website for finding holidays, tours and cars, with an admin panel behind it.",
    image: "/projects/bizarexpendition.png",
    whole: true,
    tone: "slate",
    facts: [
      { label: "Made for", text: "A travel agency and its travellers." },
      { label: "What I built", text: "Both sides: the public website that travellers see, and the admin panel the agency works in." },
    ],
    parts: [
      { name: "Search", does: "Travellers look up their next destination from the top of the page." },
      { name: "Trips", does: "Getaways, holidays and speciality tours, each with its own place in the menu." },
      { name: "Car hire", does: "A separate section for hiring a car." },
      { name: "Contact", does: "WhatsApp at the top of the page and a trip planner chat in the corner." },
    ],
  },
  {
    title: "Software listing platform",
    kind: "Web platform",
    summary: "A site where software is listed for others to find, redesigned and moved off WordPress.",
    image: "/projects/cloudfindr-software-listing.png",
    whole: true,
    facts: [
      { label: "My role", text: "The only developer. A design team joined near the end." },
      { label: "Problem", text: "The old site ran on WordPress and needed a new design on a new base." },
      { label: "What I built", text: "The whole front end in Next.js, from Photoshop designs, connected to a Strapi backend." },
    ],
    stack: ["Next.js", "Strapi"],
  },
  {
    title: "Credit card website",
    kind: "Company website, admin panel",
    summary: "A website for a credit card company in Mumbai, run entirely from its admin panel.",
    image: "/projects/paramotordt-card.png",
    whole: true,
    facts: [
      { label: "My role", text: "The only developer." },
      { label: "Hardest part", text: "PostgreSQL was new to me. I spent the first month or so strengthening my backend skills, then built the site on it." },
      { label: "What I built", text: "An admin panel that controls the text, the fonts and the enquiries, with emails sent through Nodemailer." },
    ],
    stack: ["PostgreSQL", "Nodemailer"],
  },
];

// Shorter work, shown as a list under the projects.
export const moreWork: { title: string; note: string }[] = [
  { title: "Photographers", note: "Website with a Strapi backend, built alone" },
  { title: "Printing press", note: "Static website" },
  { title: "Makeup artist", note: "Static website" },
  { title: "College18", note: "Daily changes, new pages, backups, testing and deployment" },
  { title: "College Apply", note: "Daily changes, new pages, backups, testing and deployment" },
];

// Add jobs, internships or education here. The section appears once it has an entry.
export const experience: { period: string; title: string; place: string; detail: string }[] = [];

// One list per phase: interface, server, data, deployment.
export const layers = ["Interface", "Server", "Data", "Deployment"];
export const process = [
  { title: "Understand", text: "Agree who the site is for and what can wait.", work: ["Who visits and why", "Rules the business follows", "What has to be stored", "Domain and hosting needs"] },
  { title: "Design", text: "Plan the screens and the data model together.", work: ["Screens and empty states", "Routes and permissions", "Tables or documents", "Preview and production"] },
  { title: "Build", text: "One working feature at a time, top to bottom.", work: ["Pages and components", "Routes with input checks", "Queries and indexes", "A preview for each branch"] },
  { title: "Test", text: "Try to break it before a visitor does.", work: ["Phones, keyboard, slow network", "Wrong and missing input", "Restore from a backup", "Client review on the preview"] },
  { title: "Deploy", text: "Go live, watch it, and keep a way back.", work: ["Speed check on the live site", "Logs and errors", "Access limited to the server", "Domain on, rollback ready"] },
];
