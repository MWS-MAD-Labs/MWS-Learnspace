import { describe, expect, it } from "bun:test";
import { fillTokens, leftTokens, tokenValues, unknownTokens } from "../utils/narrative-tokens";

const words = {
  nick_name: "Ana",
  homeroom_teachers: ["Bu Rina"],
  supporting_homeroom_teachers: [],
  subject_teachers: [{ subject: "Math", name: "Pak Dedi" }],
  principal: "Bu Sari",
  se_head: null,
  guardians: [
    { name: "Dewi", relationship: "MOTHER" as const },
    { name: "Bapak Hadi", relationship: "FATHER" as const },
  ],
};
const values = tokenValues({ full_name: "Ana Lestari", class_label: "Grade 1 Alpha" }, words, "November 2026");

describe("the words of a narrative", () => {
  it("puts the words of the student in place of the tokens, and #N for the nickname", () => {
    expect(fillTokens("{nick_name} of {class} in {period}. #N is {student_name}.", values)).toBe("Ana of Grade 1 Alpha in November 2026. Ana is Ana Lestari.");
    expect(fillTokens("{homeroom_teacher} and {principal}", values)).toBe("Bu Rina and Bu Sari");
  });

  it("greets the family as the school writes it, and names one teacher of a subject", () => {
    expect(fillTokens("{mother}, {father}", values)).toBe("Ibu Dewi, Bapak Hadi");
    expect(fillTokens("{parents}", values)).toBe("Ibu Dewi dan Bapak Hadi");
    expect(fillTokens("{subject_teacher:math} {subject_teachers}", values)).toBe("Pak Dedi Pak Dedi (Math)");
  });

  it("leaves a word with nothing to say in the text, so it is seen", () => {
    expect(fillTokens("{guardian} {subject_teacher:Art}", values)).toBe("{guardian} {subject_teacher:Art}");
  });
});

describe("the words between braces that nothing fills", () => {
  it("knows the words of the list and the teacher of a subject of the class, whatever the case of the subject", () => {
    expect(unknownTokens("{student_name}, #N, {subject_teacher:MATH} and {parents}.", ["Math"])).toEqual([]);
    expect(unknownTokens("{fater}, {Student_Name}, {subject_teacher:Art} and {fater}.", ["Math"])).toEqual(["{fater}", "{Student_Name}", "{subject_teacher:Art}"]);
  });

  it("finds what a filled text still holds: a word the student has nothing for, and #N without a nickname", () => {
    expect(leftTokens("Dear Ibu Rina, Ana.")).toEqual([]);
    expect(leftTokens("Dear {mother}, #N.")).toEqual(["{mother}", "#N"]);
  });
});
