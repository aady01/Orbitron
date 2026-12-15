"use client";

import { useEffect, useState } from "react";

export const useAppOrigin = () => {
  const [origin, setOrigin] = useState("");

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  return origin;
};
