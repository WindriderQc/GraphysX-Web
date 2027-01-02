import { test } from "node:test";
import assert from "node:assert/strict";
import { importBrowserModule } from "./support/import-browser-module.mjs";

const { placeNamed, spokenWay } = await importBrowserModule(new URL("../src/station/spoken-places.ts", import.meta.url));

test("a whole order moves the view, as speech recognition writes it", () => {
  for (const [text, way] of [
    ["Montre-moi UGAlien.", "ugalien"], ["montre moi U.G. Alien", "ugalien"], ["Montre-moi Eugé Alien", "ugalien"], ["Va à UG Frank", "ugfrank"], ["Montre-moi Franck", "ugfrank"],
    ["Amène-moi à UGBrutal, s'il te plaît.", "ugbrutal"], ["Nestor, montre-moi la Terre", "earth"], ["Va à la maison", "home"], ["Ramène-moi chez nous", "home"],
    ["Montre-moi la station.", "station"], ["Retourne à la station", "station"], ["Montre-moi la station spatiale", "iss"], ["Va voir l'ISS", "iss"], ["Je veux voir la Terre et la Lune", "system"],
    ["Va sur le pont", "dock"], ["Show me the Earth", "earth"], ["Retour", "back"], ["Reviens en arrière.", "back"], ["Redresse la vue", "upright"],
  ]) assert.equal(spokenWay(text), way, text);
});

test("anything more than an order stays a request for Nestor", () => {
  for (const text of ["", "La maison", "Montre-moi une photo de castor", "Montre-moi la Terre vue de Mars", "La maison est-elle fermée ?", "Montre-moi les tâches de la maison", "Va à la maison et ferme les lumières",
    "Ne va pas à la maison", "Je reviens de la maison", "Comment va la station ?", "Montre-moi un alien", "C'est quoi UGAlien ?", "Montre-moi la deuxième", "Va", "Station", "CloudX, montre-moi la Terre",
    "Retourne-moi mon courriel", "Montre-moi la maison de mes parents"]) assert.equal(spokenWay(text), null, text);
});

test("his tool names a place with or without its article, and nothing else", () => {
  for (const [name, id] of [["Terre", "earth"], ["la maison", "home"], ["UGAlien", "ugalien"], ["Terre–Lune", "system"], ["Pont", "dock"], ["ISS", "iss"], ["Station", "station"]]) assert.equal(placeNamed(name), id, name);
  for (const name of ["Mars", "", "montre-moi la Terre", "constructor"]) assert.equal(placeNamed(name), null, name);
});
