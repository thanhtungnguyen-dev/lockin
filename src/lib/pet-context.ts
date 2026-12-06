import { createContext } from "react";
export const PetStyleContext = createContext({
  skin: "",
  level: 1,
  exam: false,
  still: false,
  /** Visual Effects: Mochi reacts to the music beat. */
  beatSync: true,
  ending: false,
  stage: "neutral",
});
