export function Msg({ text }: { text: string }) {
  return text ? <p role="alert">{text}</p> : null;
}
