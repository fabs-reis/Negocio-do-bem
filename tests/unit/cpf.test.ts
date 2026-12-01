import { describe, expect, it } from "vitest";
import { cpfValido, limparCpf, mascararCpf, miolo } from "@/lib/cpf";

describe("CPF", () => {
  it("valida os dígitos verificadores, com ou sem pontuação", () => {
    expect(cpfValido("123.456.789-09")).toBe(true);
    expect(cpfValido("12345678909")).toBe(true);
    expect(cpfValido("123.456.789-10")).toBe(false);
    expect(cpfValido("123")).toBe(false);
  });

  it("recusa os números repetidos, que passam na conta", () => {
    expect(cpfValido("111.111.111-11")).toBe(false);
    expect(cpfValido("00000000000")).toBe(false);
  });

  it("mascara deixando só os 6 dígitos do meio, como a Receita mostra dos sócios", () => {
    expect(mascararCpf("123.456.789-09")).toBe("***.456.789-**");
    expect(limparCpf("***.456.789-**")).toBe("456789");
  });

  it("lê os 6 dígitos do meio dos dois formatos", () => {
    expect(miolo("***.456.789-**")).toBe("456789");
    expect(miolo("***456789**")).toBe("456789");
    expect(miolo("12345678909")).toBeNull();
    expect(miolo(null)).toBeNull();
  });
});
