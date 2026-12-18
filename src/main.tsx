import React from "react";
import { createRoot } from "react-dom/client";
import { services } from "./app/runtime";
import { App } from "./presentation/App";
import { ServicesContext } from "./presentation/ServicesContext";
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ServicesContext.Provider value={services}>
      <App />
    </ServicesContext.Provider>
  </React.StrictMode>,
);
