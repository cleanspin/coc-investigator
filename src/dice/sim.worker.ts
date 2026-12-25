import { simulate, type SimRequest } from "./sim";

const scope = self as unknown as {
  onmessage: (e: MessageEvent<SimRequest & { id: number }>) => void;
  postMessage(message: unknown, transfer: Transferable[]): void;
};
scope.onmessage = ({ data }) => {
  const result = simulate(data);
  scope.postMessage({ id: data.id, ...result }, [result.data.buffer]);
};
