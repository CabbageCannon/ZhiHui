import { createContext, useContext } from "react";
import type { Conference, User } from "./types";
export const AppContext = createContext<{
  user: User | null;
  setUser: (user: User | null) => void;
  conference?: Conference;
  refreshConference: () => void;
}>({ user: null, setUser: () => {}, refreshConference: () => {} });
export const useApp = () => useContext(AppContext);
