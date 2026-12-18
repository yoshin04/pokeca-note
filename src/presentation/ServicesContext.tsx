import { createContext, useContext } from "react";
import type { AppServices } from "../application/ports";
export const ServicesContext = createContext<AppServices | null>(null);
export function useServices() {
  const services = useContext(ServicesContext);
  if (!services) throw Error("Application services were not provided");
  return services;
}
