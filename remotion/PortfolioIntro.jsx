import React from "react";
import { AbsoluteFill, Audio, Sequence, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { DEFAULT_CONTENT } from "../src/data/content.js";
// Voice over: edge-tts, suara id-ID-ArdiNeural
import voHero from "./voiceover/1.mp3";
import voServices from "./voiceover/2.mp3";
import voProjects from "./voiceover/3.mp3";
import voOutro from "./voiceover/4.mp3";

// Warna dan font mengikuti src/styles/portfolio.css
const COLOR = {
  bg: "#F7F9FC",
  surface: "#EAF0F8",
  accent: "#2563EB",
  highlight: "#38BDF8",
  navy: "#0F172A",
  soft: "#4B5563"
};
const DISPLAY = '"Fraunces", "Palatino Linotype", Palatino, Georgia, serif';
const BODY = '"Epilogue", Candara, "Trebuchet MS", sans-serif';

const { profile, services, projects, settings } = DEFAULT_CONTENT;

/** Elemen muncul naik dengan pegas, mulai dari frame `delay`. */
const Rise = ({ delay = 0, style, children }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = spring({ frame: frame - delay, fps, config: { damping: 200 } });
  return (
    <div style={{ ...style, opacity: t, transform: `translateY(${(1 - t) * 48}px)` }}>{children}</div>
  );
};

/** Satu adegan: memudar keluar di 12 frame terakhir. */
const Scene = ({ duration, background = COLOR.bg, children }) => {
  const frame = useCurrentFrame();
  const opacity = interpolate(frame, [duration - 12, duration], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp"
  });
  return (
    <AbsoluteFill style={{ background }}>
      <AbsoluteFill style={{ opacity, padding: 140, justifyContent: "center", fontFamily: BODY }}>
        {children}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// Panjang tiap adegan (frame, 30 fps), mengikuti panjang file suaranya
const LENGTH = { hero: 200, services: 240, projects: 207, outro: 135 };

const SCENES = [
  { Component: () => <Hero />, length: LENGTH.hero, audio: voHero },
  { Component: () => <Services />, length: LENGTH.services, audio: voServices },
  { Component: () => <Projects />, length: LENGTH.projects, audio: voProjects },
  { Component: () => <Outro />, length: LENGTH.outro, audio: voOutro }
];

const heading = { fontFamily: DISPLAY, fontWeight: 600, fontSize: 92, color: COLOR.navy, marginBottom: 64 };

const Hero = () => (
  <Scene duration={LENGTH.hero}>
    <Rise style={{ fontFamily: DISPLAY, fontWeight: 600, fontSize: 250, lineHeight: 1, color: COLOR.navy }}>
      {profile.heroTitle}
    </Rise>
    <Rise delay={10} style={{ width: 240, height: 12, borderRadius: 12, background: COLOR.accent, margin: "40px 0" }} />
    <Rise delay={18} style={{ fontSize: 52, lineHeight: 1.45, color: COLOR.soft, maxWidth: 1300 }}>
      {profile.heroDescription}
    </Rise>
  </Scene>
);

const Services = () => (
  <Scene duration={LENGTH.services}>
    <Rise style={heading}>Layanan</Rise>
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 40 }}>
      {services.map((service, i) => (
        <Rise key={service.title} delay={10 + i * 8} style={{ background: COLOR.surface, borderRadius: 40, padding: 48 }}>
          <div style={{ fontSize: 44, color: COLOR.accent }}>{service.symbol}</div>
          <div style={{ fontFamily: DISPLAY, fontWeight: 600, fontSize: 48, color: COLOR.navy }}>{service.title}</div>
          <div style={{ fontSize: 30, lineHeight: 1.45, color: COLOR.soft, marginTop: 12 }}>{service.description}</div>
        </Rise>
      ))}
    </div>
  </Scene>
);

const Projects = () => (
  <Scene duration={LENGTH.projects}>
    <Rise style={heading}>Proyek</Rise>
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 40 }}>
      {projects.map((project, i) => (
        <Rise key={project.title} delay={10 + i * 8} style={{ background: COLOR.navy, borderRadius: 40, padding: 48, height: 440, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
          <div style={{ fontSize: 96, color: COLOR.highlight }}>{project.symbol}</div>
          <div>
            <div style={{ fontSize: 26, color: COLOR.highlight, marginBottom: 12 }}>{project.type}</div>
            <div style={{ fontFamily: DISPLAY, fontWeight: 600, fontSize: 48, lineHeight: 1.2, color: COLOR.bg }}>{project.title}</div>
          </div>
        </Rise>
      ))}
    </div>
  </Scene>
);

const Outro = () => (
  <Scene duration={LENGTH.outro} background={COLOR.navy}>
    <Rise style={{ textAlign: "center", fontFamily: DISPLAY, fontWeight: 600, fontSize: 150, color: COLOR.bg }}>
      {settings.siteName}
    </Rise>
    <Rise delay={8} style={{ textAlign: "center", fontSize: 46, color: COLOR.highlight }}>
      IT &amp; Network Solutions
    </Rise>
  </Scene>
);

export const DURATION = SCENES.reduce((total, scene) => total + scene.length, 0);

export const PortfolioIntro = () => (
  <AbsoluteFill>
    {SCENES.map(({ Component, length, audio }, i) => (
      <Sequence key={audio} from={SCENES.slice(0, i).reduce((total, scene) => total + scene.length, 0)} durationInFrames={length}>
        <Component />
        {/* Suara mulai sedikit setelah adegan muncul */}
        <Sequence from={10}><Audio src={audio} /></Sequence>
      </Sequence>
    ))}
  </AbsoluteFill>
);
