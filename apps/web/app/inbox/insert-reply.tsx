"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";

type Insert = (body: string) => void;

const InsertContext = createContext<{ register: (insert: Insert) => void; insert: Insert } | null>(null);

export function ReplyInsertProvider({ children }: { children: React.ReactNode }) {
  const current = useRef<Insert>(() => {});
  const [api] = useState(() => ({
    register(insert: Insert) {
      current.current = insert;
    },
    insert(body: string) {
      current.current(body);
    },
  }));

  return <InsertContext.Provider value={api}>{children}</InsertContext.Provider>;
}

export function useRegisterInsert(insert: Insert) {
  const context = useContext(InsertContext);
  useEffect(() => {
    context?.register(insert);
  }, [context, insert]);
}

export function useInsertReply(): Insert {
  const context = useContext(InsertContext);
  return context?.insert ?? (() => {});
}
