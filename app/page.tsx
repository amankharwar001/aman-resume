import Image from "next/image";
import World from "@/components/World";
import Apart from "@/components/Apart";
import Measured from "@/components/Measured";
import SceneBar from "@/components/SceneBar";
import Header from "@/components/Header";
import Story from "@/components/Story";
import Words from "@/components/Words";
import { experience, layers, moreWork, person, process, projects, type Project } from "@/data/site";
import { stations } from "@/data/stations";

const contacts = [
  { label: "Email", value: person.email, href: `mailto:${person.email}`, text: person.email },
  { label: "Phone", value: person.phone, href: `tel:${person.phone.replaceAll(" ", "")}`, text: person.phone },
  { label: "GitHub", value: person.github, href: person.github, text: "See my code" },
  { label: "LinkedIn", value: person.linkedin, href: person.linkedin, text: "See my profile" },
  { label: "Resume", value: person.resume, href: person.resume, text: "Open the PDF" },
].filter((c) => c.value);

function Links({ project: p }: { project: Project }) {
  if (!p.live && !p.code) return null;
  return (
    <div className="row">
      {p.live && <a className="button" href={p.live}>Open the site</a>}
      {p.code && <a className="button quiet" href={p.code}>Read the code</a>}
    </div>
  );
}

export default function Page() {
  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <Header />

      <main id="main">
        <World />
        <div id="world">
          <section className="hero" id="top" data-station>
            <div className="hero-text">
              <h1>{person.headline}</h1>
              <p>{person.intro}</p>
              <div className="row">
                <a className="button" href="#projects">See projects</a>
                <a className="button quiet" href="#about">Come inside</a>
              </div>
            </div>
            <SceneBar />
          </section>
          {stations.map((s) => (
            <section className="stage" id={s.id} key={s.id} data-station>
              <div className="panel">
                <h2><Words text={s.title} /></h2>
                <p><Words text={s.text} /></p>
                {s.tools ? <ul className="panel-tools">{s.tools.split(", ").map((tool) => <li key={tool}>{tool}</li>)}</ul> : <a className="button" href="#projects">See projects</a>}
              </div>
            </section>
          ))}
        </div>

        <Story />

        <section className="projects solid" id="projects">
          <div className="index">
            <h2>Projects</h2>
            <ul>
              {projects.map((p, i) => (
                <li key={p.title}>
                  <a href={`#project-${i + 1}`}><b>{p.title}</b><span>{p.summary}</span><span>{p.kind}</span></a>
                </li>
              ))}
            </ul>
          </div>
          {projects.map((p, i) => p.tone && (
            <article key={p.title} id={`project-${i + 1}`} className={p.tone}>
              <Apart project={p} />
              <div className="case">
                <h3>{p.title}</h3>
                <p className="summary">{p.summary}</p>
                {p.facts && <dl>{p.facts.map((f) => <div key={f.label}><dt>{f.label}</dt><dd>{f.text}</dd></div>)}</dl>}
                <Links project={p} />
              </div>
              {(p.flow || p.parts || p.model || p.stack) && (
                <div className="sheet">
                  {p.flow && (
                    <div>
                      <h4>How it flows</h4>
                      <ol className="flow">{p.flow.map((f) => <li key={f}>{f}</li>)}</ol>
                    </div>
                  )}
                  {p.parts && (
                    <div className="wide">
                      <h4>What is inside</h4>
                      <dl className="parts">{p.parts.map((f) => <div key={f.name}><dt>{f.name}</dt><dd>{f.does}</dd></div>)}</dl>
                    </div>
                  )}
                  {p.model && (
                    <div className="wide">
                      <h4>Data model</h4>
                      <div className="model">
                        {p.model.map((t) => (
                          <div key={t.name}>
                            <b>{t.name}</b>
                            {t.fields.map((f) => {
                              const [name, link] = f.split(" > ");
                              return <span key={f}>{name}{link && <i>{link}</i>}</span>;
                            })}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {p.stack && (
                    <div>
                      <h4>Stack</h4>
                      <ul className="tags">{p.stack.map((s) => <li key={s}>{s}</li>)}</ul>
                    </div>
                  )}
                </div>
              )}
            </article>
          ))}
          <div className="shelf">
            {projects.map((p, i) => !p.tone && (
              <div className="card" key={p.title} id={`project-${i + 1}`}>
                <div className={p.whole ? "card-picture whole" : "card-picture"}>
                  <Image src={p.image} alt="" width={1600} height={1000} sizes="(max-width: 900px) 100vw, 50vw" />
                  {p.illustration && <span className="drawn">Illustration</span>}
                </div>
                <h3>{p.title}</h3>
                <p>{p.summary}</p>
                {p.facts && <dl>{p.facts.map((f) => <div key={f.label}><dt>{f.label}</dt><dd>{f.text}</dd></div>)}</dl>}
                {p.stack && <p className="built">Built with {new Intl.ListFormat("en").format(p.stack)}</p>}
                <Links project={p} />
              </div>
            ))}
          </div>
          {moreWork.length > 0 && (
            <div className="more" id="more">
              <h3>More websites</h3>
              <ul>{moreWork.map((w) => <li key={w.title}><b>{w.title}</b><span>{w.note}</span></li>)}</ul>
            </div>
          )}
        </section>

        {experience.length > 0 && (
          <section className="band experience solid" id="experience">
            <div className="inner">
              <h2>Experience</h2>
              {experience.map((e) => (
                <article key={e.period + e.title}>
                  <p>{e.period}</p>
                  <div>
                    <h3>{e.title}, {e.place}</h3>
                    <p>{e.detail}</p>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        <section className="band process solid" id="process">
          <div className="inner">
            <h2>From idea to live, on every layer</h2>
            <ol>
              {process.map((s) => (
                <li key={s.title}>
                  <h3>{s.title}</h3>
                  <p>{s.text}</p>
                  {s.work.map((w, i) => <div key={w}><span>{layers[i]}</span>{w}</div>)}
                </li>
              ))}
            </ol>
          </div>
        </section>

        <Measured />

        <section className="band contact" id="contact" data-station>
          <div className="inner">
            <h2>Contact me</h2>
            <p>Hiring, or have a website to build? Tell me about the role or the project.</p>
            <ul>
              {contacts.map((c) => (
                <li key={c.label}><a href={c.href}><span>{c.label}</span><b>{c.text}</b></a></li>
              ))}
            </ul>
          </div>
        </section>
      </main>

      <footer>
        <p>{person.name}, {person.role.toLowerCase()}</p>
      </footer>
    </>
  );
}
