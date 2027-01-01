import { createInterface } from "node:readline";
import { Writable } from "node:stream";

/** Asks in the terminal. A secret answer is never echoed. */
export function ask(question, { secret = false } = {}) {
  let muted = false;
  const output = new Writable({
    write(chunk, encoding, done) {
      if (!muted) process.stdout.write(chunk, encoding);
      done();
    },
  });
  const input = createInterface({ input: process.stdin, output, terminal: true });
  return new Promise((resolve) => {
    input.question(question, (answer) => {
      input.close();
      if (secret) process.stdout.write("\n");
      resolve(secret ? answer : answer.trim());
    });
    muted = secret;
  });
}
