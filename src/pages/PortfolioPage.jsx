import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Lenis from "lenis";
import "lenis/dist/lenis.css";
import { requestApi } from "../api";
import MyceliumBackground from "../components/MyceliumBackground";
import ProjectArt from "../components/ProjectArt";
import { recordVisit } from "../visit";
import { EntryCard, SECTIONS } from "./LibraryPage";
import { CONTENT_UPDATE_STORAGE_KEY, DEFAULT_CONTENT } from "../data/content";
import { isPlaceholderEmail } from "../data/profile";
import "../styles/portfolio.css";

const navigation = [
  ["approach", "Tentang"],
  ["services", "Layanan"],
  ["projects", "Proyek"],
  ["contact", "Kontak"]
];

const approachSteps = [
  ["Analisis kebutuhan", "Memetakan perangkat, pengguna, dan alur data sebelum menyentuh konfigurasi."],
  ["Konfigurasi tepat", "VLAN, routing, dan firewall disusun sesuai kebutuhan, tidak berlebihan."],
  ["Uji dan dokumentasi", "Setiap perubahan diuji, lalu dicatat dalam topologi dan catatan konfigurasi."],
  ["Siap berkembang", "Struktur dibuat agar mudah ditambah tanpa harus membangun ulang dari awal."]
];

const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const canHover = () => window.matchMedia("(hover: hover) and (pointer: fine)").matches;

function MagneticLink({ className, children, ...props }) {
  const ref = useRef(null);
  const onPointerMove = (event) => {
    if (!canHover() || prefersReducedMotion()) return;
    const rect = ref.current.getBoundingClientRect();
    const x = (event.clientX - rect.left - rect.width / 2) * 0.22;
    const y = (event.clientY - rect.top - rect.height / 2) * 0.3;
    ref.current.style.transform = `translate(${x}px, ${y}px)`;
  };
  const onPointerLeave = () => { ref.current.style.transform = ""; };
  return (
    <a ref={ref} className={`magnetic ${className}`} onPointerMove={onPointerMove} onPointerLeave={onPointerLeave} {...props}>
      {children}
    </a>
  );
}

function PortfolioPage() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [publicationsOpen, setPublicationsOpen] = useState(false);
  const navRef = useRef(null);
  const [activeMenu, setActiveMenu] = useState("top");
  const [scrolled, setScrolled] = useState(false);
  const [content, setContent] = useState(DEFAULT_CONTENT);
  const [contactStatus, setContactStatus] = useState({ type: "", text: "" });
  const [sending, setSending] = useState(false);
  const [latest, setLatest] = useState({ unduhan: [], artikel: [] });
  const lenisRef = useRef(null);
  const navListRef = useRef(null);
  const approachRef = useRef(null);
  const profile = content.profile;
  const { settings } = content;
  const hasEmail = !isPlaceholderEmail(profile.email);
  const brandInitial = settings.siteName.trim().charAt(0).toUpperCase() || "N";

  useEffect(() => {
    let active = true;
    const refreshContent = () => requestApi("/api/content")
      .then((data) => { if (active) setContent(data); })
      .catch((error) => console.error(error));
    const onStorage = (event) => {
      if (event.key === CONTENT_UPDATE_STORAGE_KEY) refreshContent();
    };
    refreshContent();
    window.addEventListener("storage", onStorage);
    return () => {
      active = false;
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  useEffect(() => {
    document.title = `${settings.siteName} — IT & Network Solutions`;
  }, [settings.siteName]);

  useEffect(() => { recordVisit(); }, []);

  useEffect(() => {
    requestApi("/api/downloads").then((items) => setLatest((current) => ({ ...current, unduhan: items.slice(0, 3) }))).catch(() => {});
    requestApi("/api/posts").then((items) => setLatest((current) => ({ ...current, artikel: items.slice(0, 3) }))).catch(() => {});
  }, []);

  // Datang dari halaman lain dengan /#bagian: gulir setelah halaman tersusun.
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (!id) return undefined;
    const timer = window.setTimeout(() => document.getElementById(id)?.scrollIntoView(), 250);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const lenis = new Lenis({ autoRaf: true, lerp: 0.075, smoothWheel: true, wheelMultiplier: 0.9, respectReducedMotion: false });
    lenisRef.current = lenis;

    const revealObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-visible");
        revealObserver.unobserve(entry.target);
      });
    }, { threshold: 0.14 });
    document.querySelectorAll("[data-reveal]").forEach((element) => revealObserver.observe(element));

    const sectionObserver = new IntersectionObserver((entries) => {
      const visible = entries
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (visible) setActiveMenu(visible.target.id);
    }, { rootMargin: "-35% 0px -55% 0px", threshold: [0, 0.2, 0.5] });
    document.querySelectorAll("main section[id]").forEach((section) => sectionObserver.observe(section));

    // Garis akar di bagian "Tentang" tumbuh mengikuti posisi gulir.
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        setScrolled(window.scrollY > 24);
        const section = approachRef.current;
        if (!section) return;
        const rect = section.getBoundingClientRect();
        const progress = Math.min(1, Math.max(0, (window.innerHeight * 0.75 - rect.top) / (rect.height * 0.8)));
        section.style.setProperty("--grow", progress.toFixed(3));
      });
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      revealObserver.disconnect();
      sectionObserver.disconnect();
      lenis.destroy();
      lenisRef.current = null;
    };
  }, [content, latest]);

  // Indikator menu yang meluncur ke tautan aktif.
  const moveIndicator = useCallback(() => {
    const list = navListRef.current;
    const link = list?.querySelector("a.active");
    if (!list || !link) {
      list?.style.setProperty("--indicator-opacity", "0");
      return;
    }
    const listRect = list.getBoundingClientRect();
    const linkRect = link.getBoundingClientRect();
    list.style.setProperty("--indicator-x", `${linkRect.left - listRect.left}px`);
    list.style.setProperty("--indicator-w", `${linkRect.width}px`);
    list.style.setProperty("--indicator-opacity", "1");
  }, []);

  useLayoutEffect(() => { moveIndicator(); }, [activeMenu, content, moveIndicator]);
  useEffect(() => {
    window.addEventListener("resize", moveIndicator);
    return () => window.removeEventListener("resize", moveIndicator);
  }, [moveIndicator]);

  // Menu HP dan dropdown Publikasi tertutup dengan Escape atau klik di luar navbar.
  useEffect(() => {
    if (!menuOpen && !publicationsOpen) return undefined;
    const close = () => { setMenuOpen(false); setPublicationsOpen(false); };
    const onKey = (event) => { if (event.key === "Escape") close(); };
    const onPointer = (event) => { if (!navRef.current?.contains(event.target)) close(); };
    window.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [menuOpen, publicationsOpen]);

  const sendContactMessage = async (event) => {
    event.preventDefault();
    setContactStatus({ type: "", text: "" });
    setSending(true);
    const form = event.currentTarget;
    const formData = new FormData(form);
    try {
      await requestApi("/api/contact", {
        method: "POST",
        body: JSON.stringify({
          name: formData.get("name"),
          email: formData.get("email"),
          message: formData.get("message"),
          website: formData.get("website")
        })
      });
      form.reset();
      setContactStatus({ type: "success", text: "Pesan berhasil dikirim. Terima kasih sudah menghubungi saya." });
    } catch (error) {
      setContactStatus({ type: "error", text: error.message || "Pesan tidak dapat dikirim. Coba lagi nanti." });
    } finally {
      setSending(false);
    }
  };

  const scrollToSection = (event, id) => {
    event.preventDefault();
    setMenuOpen(false);
    const target = document.getElementById(id);
    if (!target) return;
    if (lenisRef.current) lenisRef.current.scrollTo(target, { offset: id === "top" ? 0 : -72 });
    else window.scrollTo({ top: Math.max(0, target.getBoundingClientRect().top + window.scrollY - 72) });
    window.history.pushState(null, "", `#${id}`);
  };

  const visibleNavigation = navigation.filter(([id]) => (id !== "services" || settings.showServices)
    && (id !== "projects" || settings.showProjects));
  const libraryLinks = [["unduhan", "Unduhan", settings.showDownloads !== false], ["artikel", "Artikel", settings.showArticles !== false]]
    .filter(([, , shown]) => shown);
  const primaryTarget = settings.showProjects ? "projects" : "contact";
  const titleCharacters = Array.from(profile.heroTitle);

  return (
    <div className="portfolio-page">
      <MyceliumBackground />
      <div className="grain" aria-hidden="true"></div>

      <header className={`site-header ${scrolled ? "is-scrolled" : ""}`}>
        <nav className="nav container" aria-label="Navigasi utama" ref={navRef}>
          <a className="brand" href="#top" onClick={(event) => scrollToSection(event, "top")}>
            <span className="brand-pebble" aria-hidden="true">{brandInitial}</span>
            <span>{settings.siteName}</span>
          </a>
          <button
            className={`nav-toggle ${menuOpen ? "open" : ""}`}
            type="button"
            aria-expanded={menuOpen}
            aria-controls="nav-links"
            aria-label={menuOpen ? "Tutup menu" : "Buka menu"}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <span></span><span></span><span></span>
          </button>
          <ul className={`nav-links ${menuOpen ? "open" : ""}`} id="nav-links" ref={navListRef}>
            {visibleNavigation.map(([id, label]) => (
              <li key={id}>
                <a
                  className={activeMenu === id ? "active" : ""}
                  aria-current={activeMenu === id ? "true" : undefined}
                  href={`#${id}`}
                  onClick={(event) => scrollToSection(event, id)}
                >
                  {label}
                </a>
              </li>
            ))}
            {libraryLinks.length > 0 && (
              <li className={`nav-dropdown ${publicationsOpen ? "open" : ""}`}>
                <button type="button" className="nav-dropdown-toggle" aria-expanded={publicationsOpen} aria-controls="nav-publications"
                  onClick={() => setPublicationsOpen((open) => !open)}>
                  Publikasi
                  <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6l4 4 4-4" /></svg>
                </button>
                <ul className="nav-dropdown-panel" id="nav-publications">
                  {libraryLinks.map(([path, label]) => (
                    <li key={path}>
                      <a href={`/${path}`}>
                        <strong>{label}</strong>
                        <span>{SECTIONS[path].description}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </li>
            )}
          </ul>
        </nav>
      </header>

      <main>
        <section className="hero" id="top">
          <div className="hero-blob" aria-hidden="true">
            <svg viewBox="0 0 600 600">
              <path d="M421 95c58 40 104 104 101 172-3 70-55 145-121 192-66 46-147 64-211 33-64-30-111-109-117-186-6-77 29-152 88-196 59-45 142-55 260-15z" />
            </svg>
          </div>
          <div className="hero-content container">
            <p className="hero-kicker" data-reveal>IT infrastructure, jaringan, dan pengembangan web</p>
            <h1 className={`hero-title ${titleCharacters.length > 14 ? "is-long" : ""}`} aria-label={profile.heroTitle}>
              {titleCharacters.map((character, index) => (
                <span className="hero-letter" aria-hidden="true" style={{ "--i": index }} key={`${character}-${index}`}>
                  {character === " " ? " " : character}
                </span>
              ))}
            </h1>
            <p className="hero-description" data-reveal style={{ "--delay": "420ms" }}>{profile.heroDescription}</p>
            <div className="hero-actions" data-reveal style={{ "--delay": "560ms" }}>
              <MagneticLink className="button button-primary" href={`#${primaryTarget}`} onClick={(event) => scrollToSection(event, primaryTarget)}>
                {settings.showProjects ? "Lihat proyek" : "Hubungi saya"}
              </MagneticLink>
              {settings.showProjects && (
                <a className="button button-ghost" href="#contact" onClick={(event) => scrollToSection(event, "contact")}>Hubungi saya</a>
              )}
            </div>
            <p className="hero-hint" data-reveal style={{ "--delay": "700ms" }}>Gerakkan kursor atau klik di latar untuk mengirim sinyal lewat jaringan.</p>
          </div>
        </section>

        <section className="section approach-section" id="approach" ref={approachRef}>
          <div className="container">
            <div className="section-heading" data-reveal>
              <h2>Cara saya bekerja</h2>
              <p>Mulai dari analisis kebutuhan hingga pengujian akhir, setiap langkah bisa ditelusuri kembali.</p>
            </div>
            <ol className="approach-roots">
              <svg className="root-line" viewBox="0 0 1000 40" preserveAspectRatio="none" aria-hidden="true">
                <path pathLength="1" d="M0 20C120 4 220 36 340 20S560 4 680 20 880 36 1000 20" />
              </svg>
              {approachSteps.map(([title, description], index) => (
                <li className="approach-step" data-reveal style={{ "--delay": `${index * 120}ms` }} key={title}>
                  <span className="step-number">{String(index + 1).padStart(2, "0")}</span>
                  <h3>{title}</h3>
                  <p>{description}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {settings.showServices && content.services.length > 0 && (
          <section className="section services-section" id="services">
            <div className="container">
              <div className="section-heading" data-reveal>
                <h2>Layanan</h2>
                <p>Solusi yang stabil, aman, terukur, dan siap berkembang sesuai kebutuhan.</p>
              </div>
              <div className="service-grid">
                {content.services.map(({ title, description }, index) => (
                  <article className="service-card" data-reveal style={{ "--delay": `${index * 90}ms` }} key={`${title}-${index}`}>
                    <span className="card-index">{String(index + 1).padStart(2, "0")}</span>
                    <h3>{title}</h3>
                    <p>{description}</p>
                    <svg className="card-root" viewBox="0 0 200 12" preserveAspectRatio="none" aria-hidden="true">
                      <path pathLength="1" d="M0 6C30 0 50 12 80 6s50-6 80 0 30 4 40 0" />
                    </svg>
                  </article>
                ))}
              </div>
            </div>
          </section>
        )}

        {settings.showProjects && content.projects.length > 0 && (
          <section className="section projects-section" id="projects">
            <div className="container">
              <div className="section-heading" data-reveal>
                <h2>Proyek</h2>
                <p>Penerapan pengetahuan jaringan dan web melalui proyek yang terukur.</p>
              </div>
              <div className="project-grid">
                {content.projects.map((project, index) => (
                  <article className={`project-card art-${project.art}`} data-reveal style={{ "--delay": `${index * 110}ms` }} key={`${project.title}-${index}`}>
                    <div className={`project-visual ${project.image ? "has-image" : ""}`}>
                      {project.image ? <img src={project.image} alt={project.title} loading="lazy" /> : <ProjectArt art={project.art} />}
                    </div>
                    <p className="project-type">{project.type}</p>
                    <h3>{project.title}</h3>
                    {project.description && <p className="project-description">{project.description}</p>}
                    {project.tech && (
                      <ul className="project-tech" aria-label="Teknologi">
                        {project.tech.split(",").map((item) => item.trim()).filter(Boolean).map((item) => <li key={item}>{item}</li>)}
                      </ul>
                    )}
                    {project.link && <a className="project-link" href={project.link} target="_blank" rel="noreferrer">Lihat proyek</a>}
                  </article>
                ))}
              </div>
            </div>
          </section>
        )}

        {libraryLinks.filter(([path]) => latest[path].length > 0).map(([path]) => (
          <section className="section latest-section" id={path} key={path}>
            <div className="container">
              <div className="section-heading">
                <div><h2>{SECTIONS[path].title} terbaru</h2><p>{SECTIONS[path].description}</p></div>
                <a href={`/${path}`}>Lihat semua</a>
              </div>
              <div className="entry-grid">
                {latest[path].map((item) => <EntryCard path={path} item={item} key={item.id} />)}
              </div>
            </div>
          </section>
        ))}

        {settings.showExperience && content.experiences.length > 0 && (
          <section className="section experience-section" id="experience">
            <div className="container">
              <div className="section-heading" data-reveal><h2>Pengalaman</h2></div>
              <ol className="experience-list">
                {content.experiences.map((item, index) => (
                  <li className="experience-item" data-reveal style={{ "--delay": `${index * 90}ms` }} key={`${item.organization}-${item.period}-${index}`}>
                    <p className="experience-period">{item.period}</p>
                    <div>
                      <h3>{item.role}</h3>
                      <p className="experience-organization">{item.organization}</p>
                      <p>{item.description}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </section>
        )}

        {settings.showTestimonials && content.testimonials.length > 0 && (
          <section className="section testimonial-section" id="testimonials">
            <div className="container">
              <div className="section-heading" data-reveal><h2>Testimoni</h2></div>
              <div className="testimonial-grid">
                {content.testimonials.map((item, index) => (
                  <figure className="testimonial-card" data-reveal style={{ "--delay": `${index * 90}ms` }} key={`${item.name}-${index}`}>
                    <blockquote><p>{item.quote}</p></blockquote>
                    <figcaption><strong>{item.name}</strong><span>{item.role}</span></figcaption>
                  </figure>
                ))}
              </div>
            </div>
          </section>
        )}

        <section className="section contact-section" id="contact">
          <div className="container contact-grid">
            <div className="contact-intro" data-reveal>
              <h2>Punya kebutuhan IT atau ide website?</h2>
              <p>Ceritakan kebutuhan Anda. Saya akan membalas melalui email yang Anda cantumkan.</p>
              {hasEmail && <p className="contact-email">Atau email langsung ke <a href={`mailto:${profile.email}`}>{profile.email}</a></p>}
              {(profile.location || profile.github || profile.linkedin) && (
                <ul className="contact-links">
                  {profile.location && <li>{profile.location}</li>}
                  {profile.github && <li><a href={profile.github} target="_blank" rel="noopener noreferrer">GitHub</a></li>}
                  {profile.linkedin && <li><a href={profile.linkedin} target="_blank" rel="noopener noreferrer">LinkedIn</a></li>}
                </ul>
              )}
            </div>
            <form className="contact-form" onSubmit={sendContactMessage} data-reveal style={{ "--delay": "120ms" }}>
              <label>Nama<input name="name" autoComplete="name" maxLength="100" required /></label>
              <label>Email<input name="email" type="email" autoComplete="email" maxLength="254" required /></label>
              <label>Pesan<textarea name="message" rows="4" maxLength="2000" minLength="5" required /></label>
              <div className="form-trap" aria-hidden="true">
                <label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label>
              </div>
              {contactStatus.text && <p className={`contact-status is-${contactStatus.type}`} role="status">{contactStatus.text}</p>}
              <button className="button button-primary" type="submit" disabled={sending}>
                {sending ? "Mengirim..." : "Kirim pesan"}
              </button>
            </form>
          </div>
        </section>
      </main>

      <footer className="footer">
        <div className="container footer-grid">
          <div className="footer-brand">
            <a className="brand" href="#top" onClick={(event) => scrollToSection(event, "top")}>
              <span className="brand-pebble" aria-hidden="true">{brandInitial}</span><span>{settings.siteName}</span>
            </a>
            <p>IT infrastructure, jaringan, dan pengembangan web.</p>
          </div>
          <div>
            <h3>Tautan</h3>
            {visibleNavigation.filter(([id]) => id !== "top").map(([id, label]) => (
              <a href={`#${id}`} key={id} onClick={(event) => scrollToSection(event, id)}>{label}</a>
            ))}
            {libraryLinks.map(([path, label]) => <a href={`/${path}`} key={path}>{label}</a>)}
          </div>
          <div>
            <h3>Kontak</h3>
            {hasEmail && <a href={`mailto:${profile.email}`}>{profile.email}</a>}
            {profile.github && <a href={profile.github} target="_blank" rel="noopener noreferrer">GitHub</a>}
            {profile.linkedin && <a href={profile.linkedin} target="_blank" rel="noopener noreferrer">LinkedIn</a>}
            <a href="/admin">Panel admin</a>
          </div>
        </div>
        <div className="container footer-bottom">
          <p>© {new Date().getFullYear()} {settings.siteName}</p>
          <a href="#top" onClick={(event) => scrollToSection(event, "top")}>Kembali ke atas</a>
        </div>
      </footer>
    </div>
  );
}

export default PortfolioPage;
