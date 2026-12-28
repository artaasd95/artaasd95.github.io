import { useEffect, useState } from "react";
import resumeJson from "./data/resume.json";
import type { ResumeData } from "./types";

const resume = resumeJson as ResumeData;

type Theme = "dark" | "light";

function getInitialTheme(): Theme {
  if (typeof window === "undefined") return "dark";
  const attr = document.documentElement.getAttribute("data-theme");
  return attr === "light" ? "light" : "dark";
}

export default function App() {
  const [theme, setTheme] = useState<Theme>(getInitialTheme);
  const [focus, setFocus] = useState<string>("All");
  const [progress, setProgress] = useState<number>(0);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    try {
      localStorage.setItem("aa-theme", theme);
    } catch {
      // ignore storage errors
    }
    const favicon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (favicon) {
      favicon.href = theme === "dark" ? "/assets/logo-dark.svg" : "/assets/logo-light.svg";
    }
  }, [theme]);

  useEffect(() => {
    const onScroll = () => {
      const doc = document.documentElement;
      const max = doc.scrollHeight - doc.clientHeight;
      setProgress(max > 0 ? Math.min(100, (window.scrollY / max) * 100) : 0);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const toggleTheme = () => setTheme((prev) => (prev === "dark" ? "light" : "dark"));

  const isMatch = (tags: string[]) => focus === "All" || tags.includes(focus);
  const matchedExpCount = resume.experience.filter((e) => isMatch(e.tags)).length;
  const matchedProjCount = resume.projects.filter((p) => isMatch(p.tags)).length;

  const logoSrc = theme === "dark" ? "/assets/logo-dark.svg" : "/assets/logo-light.svg";

  return (
    <>
      <div className="progress-bar" style={{ width: `${progress}%` }} aria-hidden="true" />

      <header className="topbar">
        <div className="container topbar-inner">
          <a className="brand-link" href="#top" aria-label="Arta Asadi Home">
            <img className="brand-logo" src={logoSrc} alt="AA Monogram" width={34} height={34} />
            <span className="brand-name">{resume.name}</span>
          </a>

          <div className="nav-right">
            <nav className="nav-links" aria-label="Primary sections">
              <a href="#experience">Experience</a>
              <a href="#projects">Projects</a>
              <a href="#skills">Skills</a>
              <a href="#education">Education</a>
            </nav>

            <div className="nav-actions">
              <a className="btn-pdf" href="/assets/Arta_Asadi_Resume.pdf" download="Arta_Asadi_Resume.pdf">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="7 10 12 15 17 10" />
                  <line x1="12" y1="15" x2="12" y2="3" />
                </svg>
                <span>PDF</span>
              </a>

              <button
                type="button"
                className="theme-toggle"
                onClick={toggleTheme}
                aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
                title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              >
                {theme === "dark" ? (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <circle cx="12" cy="12" r="4.5" />
                    <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
                  </svg>
                ) : (
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                  </svg>
                )}
              </button>
            </div>
          </div>
        </div>
      </header>

      <main id="top" className="container">
        {/* Hero */}
        <section className="hero">
          <div className="hero-eyebrow">AI Engineering × Financial Intelligence</div>
          <h1 className="hero-title">{resume.name}</h1>
          <p className="hero-role">{resume.headline}</p>
          <p className="hero-sub">{resume.subheadline}</p>
          <p className="hero-summary">{resume.summary}</p>

          <div className="hero-actions">
            <a className="contact-pill primary" href="/assets/Arta_Asadi_Resume.pdf" download="Arta_Asadi_Resume.pdf">
              Download Resume PDF
            </a>
            <a className="contact-pill" href={`mailto:${resume.contact.email}`}>
              {resume.contact.email}
            </a>
            <a className="contact-pill" href={resume.contact.linkedin_url} target="_blank" rel="noreferrer">
              LinkedIn ↗
            </a>
            <a className="contact-pill" href={resume.contact.github_url} target="_blank" rel="noreferrer">
              GitHub ↗
            </a>
          </div>
        </section>

        {/* Focus Filter */}
        <div className="filter-bar" role="region" aria-label="Focus area filter">
          <span className="filter-label">Focus Filter</span>
          <div className="filter-pills">
            {resume.focusAreas.map((area) => (
              <button
                key={area}
                type="button"
                className={`filter-pill${focus === area ? " active" : ""}`}
                onClick={() => setFocus(area)}
                aria-pressed={focus === area}
              >
                {area}
              </button>
            ))}
          </div>
        </div>

        {/* Experience */}
        <section id="experience" className="section">
          <div className="section-header">
            <h2 className="section-title">Experience</h2>
            <div className="section-rule" />
            <span className="section-count">
              {focus === "All" ? `${resume.experience.length} roles` : `${matchedExpCount} / ${resume.experience.length} matched`}
            </span>
          </div>

          <div className="exp-list">
            {resume.experience.map((job, idx) => {
              const matched = isMatch(job.tags);
              return (
                <article
                  key={`${job.company}-${job.dates}`}
                  className={`exp-card${idx === 0 ? " featured" : ""}${matched ? "" : " dimmed"}`}
                >
                  <div className="exp-top">
                    <div className="exp-heading">
                      <span className="exp-company">{job.company}</span>
                      <span className="exp-sep">—</span>
                      <span className="exp-role">{job.role}</span>
                    </div>
                    <span className="exp-dates">{job.dates}</span>
                  </div>

                  <ul className="exp-bullets">
                    {job.bullets.map((b) => (
                      <li key={b.lead}>
                        <span className="bullet-lead">{b.lead}</span> {b.text}
                      </li>
                    ))}
                  </ul>

                  <div className="tag-row">
                    {job.tags.map((tag) => (
                      <span key={tag} className="tag-chip">
                        {tag}
                      </span>
                    ))}
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Selected Projects */}
        <section id="projects" className="section">
          <div className="section-header">
            <h2 className="section-title">Selected Projects</h2>
            <div className="section-rule" />
            <span className="section-count">
              {focus === "All" ? `${resume.projects.length} projects` : `${matchedProjCount} / ${resume.projects.length} matched`}
            </span>
          </div>

          <div className="projects-grid">
            {resume.projects.map((proj) => {
              const matched = isMatch(proj.tags);
              return (
                <article key={proj.name} className={`project-card${matched ? "" : " dimmed"}`}>
                  <div>
                    <div className="project-top">
                      {proj.url ? (
                        <a className="project-name" href={proj.url} target="_blank" rel="noreferrer">
                          {proj.name}
                        </a>
                      ) : (
                        <span className="project-name">{proj.name}</span>
                      )}

                      {proj.url ? (
                        <a className="project-link" href={proj.url} target="_blank" rel="noreferrer">
                          {proj.badge} ↗
                        </a>
                      ) : (
                        <span className="project-badge">{proj.badge}</span>
                      )}
                    </div>
                    <p className="project-desc">{proj.desc}</p>
                  </div>

                  <div className="tag-row">
                    {proj.tech.map((t) => (
                      <span key={t} className="tag-chip">
                        {t}
                      </span>
                    ))}
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Technical Skills */}
        <section id="skills" className="section">
          <div className="section-header">
            <h2 className="section-title">Technical Skills</h2>
            <div className="section-rule" />
          </div>

          <div className="skills-list">
            {resume.skills.map((group) => (
              <div key={group.category} className="skill-row">
                <div className="skill-cat">{group.category}</div>
                <div className="skill-val">{group.items.join(" · ")}</div>
              </div>
            ))}
          </div>
        </section>

        {/* Education & Certifications */}
        <section id="education" className="section">
          <div className="section-header">
            <h2 className="section-title">Education &amp; Certifications</h2>
            <div className="section-rule" />
          </div>

          <div className="edu-list">
            {resume.education.map((edu) => (
              <div key={edu.degree} className="edu-card">
                <div className="edu-top">
                  <span className="edu-degree">{edu.degree}</span>
                  <span className="edu-school">{edu.school}</span>
                </div>
                {edu.detail && <div className="edu-detail">{edu.detail}</div>}
              </div>
            ))}
          </div>

          <h3 className="certs-subtitle">Verified Certifications ({resume.certifications.length})</h3>
          <div className="certs-grid">
            {resume.certifications.map((cert) => (
              <a key={cert.url} className="cert-card" href={cert.url} target="_blank" rel="noreferrer">
                <div>
                  <div className="cert-title">{cert.title}</div>
                  <div className="cert-issuer">{cert.issuer}</div>
                </div>
                <span className="cert-arrow" aria-hidden="true">
                  ↗
                </span>
              </a>
            ))}
          </div>
        </section>
      </main>

      <footer className="footer">
        <div className="container footer-inner">
          <div className="footer-brand">
            <img src={logoSrc} alt="" width={22} height={22} aria-hidden="true" />
            <span>Arta Asadi · AI Engineering × Financial Intelligence</span>
          </div>
          <div className="footer-links">
            <a href={`mailto:${resume.contact.email}`}>Email</a>
            <a href={resume.contact.linkedin_url} target="_blank" rel="noreferrer">
              LinkedIn
            </a>
            <a href={resume.contact.github_url} target="_blank" rel="noreferrer">
              GitHub
            </a>
            <a href="/assets/Arta_Asadi_Resume.pdf" download="Arta_Asadi_Resume.pdf">
              PDF
            </a>
          </div>
        </div>
      </footer>
    </>
  );
}
