import { assertEquals } from "@std/assert";
import { helpText } from "../../src/help.ts";
import { COMMANDS } from "../../src/args.ts";

Deno.test("should document every command from the registry", () => {
  const help = helpText();
  for (const command of COMMANDS) {
    assertEquals(
      help.includes(command.name),
      true,
      `help should include ${command.name}`,
    );
    assertEquals(
      help.includes(command.usage),
      true,
      `help should include usage for ${command.name}`,
    );
    assertEquals(
      help.includes(command.description),
      true,
      `help should include description for ${command.name}`,
    );
  }
});

Deno.test("should document every global flag", () => {
  const help = helpText();
  for (const flag of ["--json", "--quiet", "--help", "--version"]) {
    assertEquals(help.includes(flag), true, `help should include ${flag}`);
  }
});

Deno.test("should document every exit code with its meaning", () => {
  const help = helpText();
  const exitCodes: Array<[number, string]> = [
    [0, "Success"],
    [2, "Invalid arguments"],
    [3, "Operational failure"],
    [4, "Unsupported agent"],
    [5, "Git is not available"],
  ];
  for (const [code, desc] of exitCodes) {
    assertEquals(
      help.includes(String(code)),
      true,
      `help should include exit code ${code}`,
    );
    assertEquals(
      help.includes(desc),
      true,
      `help should describe exit code ${code}`,
    );
  }
});

Deno.test("should document the error message template", () => {
  assertEquals(helpText().includes("what failed"), true);
});
