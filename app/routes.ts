import { get, post, route } from "remix/routes";

export const routes = route({
  home: get("/"),
  saveRegion: post("/"),
  settings: get("/innstillinger"),
  saveSettings: post("/innstillinger"),
  resetSettings: post("/innstillinger/tilbakestill"),
  variants: get("/varianter"),
  variant: get("/varianter/:n"),
});
