import { get, post, route } from "remix/routes";

export const routes = route({
  home: get("/"),
  saveRegion: post("/"),
  settings: get("/innstillinger"),
  saveSettings: post("/innstillinger"),
  resetSettings: post("/innstillinger/tilbakestill"),
  // Design sketches for the home screen. Not for merging.
  sketches: get("/skisser"),
  sketch: get("/skisser/:id"),
});
