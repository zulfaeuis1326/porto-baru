import React from "react";
import { Composition, registerRoot } from "remotion";
import { DURATION, PortfolioIntro } from "./PortfolioIntro.jsx";

const Root = () => (
  <Composition
    id="PortfolioIntro"
    component={PortfolioIntro}
    durationInFrames={DURATION}
    fps={30}
    width={1920}
    height={1080}
  />
);

registerRoot(Root);
