import { person } from "./site";

// The scroll journey, in order. Words between *stars* stand out. The camera path is in lib/world.ts, what Aman does is in lib/team.ts.
export const stations = [
  { id: "about", floor: "About", title: person.name, text: person.bio, tools: person.role },
  { id: "interface", floor: "Interface", title: "I start with the screen", text: "I sit down and build what people will see. It has to *load fast,* *fit every phone* and tell the visitor what is happening.", tools: "Next.js, React, HTML, CSS" },
  { id: "server", floor: "Server", title: "Then I go to the server", text: "Here I write the APIs. They *check every request,* apply the rules and send back *only what the page needs.*", tools: "Node.js, Express, REST APIs" },
  { id: "data", floor: "Data", title: "Next, we plan the data", text: "*PostgreSQL tables* when records are closely related, *MongoDB documents* when their shape varies.", tools: "PostgreSQL, MongoDB" },
  { id: "deployment", floor: "Deployment", title: "Then I deploy it", text: "Every change gets a *preview link.* Once we have checked it, I *send it out to everyone.*", tools: "Git, Vercel" },
  { id: "live", floor: "Live", title: "And the site is live", text: "Domain connected, settings in place, and a *quick way back* to the last version if something breaks.", tools: "" },
];
