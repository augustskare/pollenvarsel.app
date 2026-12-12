import { get, post, route } from "remix/routes";

export const routes = route({
  home: get("/"),
  saveRegion: post("/"),
  settings: get("/innstillinger"),
  saveSettings: post("/innstillinger"),
  resetSettings: post("/innstillinger/tilbakestill"),
  // Directions for the home screen. Not for merging.
  directions: get("/retninger"),
  direction: get("/retninger/:id"),
});
