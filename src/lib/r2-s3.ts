import "server-only";
import { AwsClient } from "aws4fetch";

// Fora do Cloudflare Workers (servidor próprio, Docker), os buckets R2 são acessados pela API
// compatível com S3, com um token R2 de leitura e escrita. Com R2_S3_ENDPOINT vazio, o site
// segue usando os bindings do Worker (UPLOADS e DOCUMENTOS).
//   R2_S3_ENDPOINT=https://<conta>.r2.cloudflarestorage.com
//   R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY: do token criado em R2 > Gerenciar tokens de API
//   R2_BUCKET_UPLOADS (padrão negocio-do-bem-fotos) e R2_BUCKET_DOCUMENTOS (padrão negocio-do-bem-documentos)

export type BucketS3 = {
  put(chave: string, conteudo: Blob, opcoes: { httpMetadata: { contentType: string } }): Promise<unknown>;
  get(chave: string): Promise<{ arrayBuffer(): Promise<ArrayBuffer> } | null>;
  delete(chaves: string | string[]): Promise<void>;
};

const PADRAO = { UPLOADS: "negocio-do-bem-fotos", DOCUMENTOS: "negocio-do-bem-documentos" } as const;

let cliente: AwsClient | undefined;

export const usaR2PorS3 = () => Boolean(process.env.R2_S3_ENDPOINT);

function clienteS3(): AwsClient {
  if (!cliente) {
    const accessKeyId = process.env.R2_ACCESS_KEY_ID;
    const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
    if (!accessKeyId || !secretAccessKey) throw new Error("Configure R2_ACCESS_KEY_ID e R2_SECRET_ACCESS_KEY para usar o R2 pela API S3.");
    cliente = new AwsClient({ accessKeyId, secretAccessKey, service: "s3", region: "auto" });
  }
  return cliente;
}

function enderecoDoObjeto(bucket: string, chave: string): string {
  const base = process.env.R2_S3_ENDPOINT!.replace(/\/$/, "");
  return `${base}/${bucket}/${chave.split("/").map(encodeURIComponent).join("/")}`;
}

async function conferir(resposta: Response, acao: string): Promise<void> {
  if (resposta.ok) return;
  const corpo = await resposta.text().catch(() => "");
  throw new Error(`R2 ${acao} falhou: ${resposta.status} ${corpo.slice(0, 200)}`);
}

/** Bucket R2 pela API S3, com a mesma forma dos bindings do Worker usada pelo site. */
export function bucketS3(binding: keyof typeof PADRAO): BucketS3 | undefined {
  if (!usaR2PorS3()) return undefined;
  const nome = process.env[`R2_BUCKET_${binding}`] || PADRAO[binding];
  return {
    async put(chave, conteudo, opcoes) {
      const corpo = new Uint8Array(await conteudo.arrayBuffer());
      const resposta = await clienteS3().fetch(enderecoDoObjeto(nome, chave), {
        method: "PUT",
        body: corpo,
        headers: { "Content-Type": opcoes.httpMetadata.contentType, "Content-Length": String(corpo.byteLength) },
      });
      await conferir(resposta, "PUT");
    },
    async get(chave) {
      const resposta = await clienteS3().fetch(enderecoDoObjeto(nome, chave), { method: "GET" });
      if (resposta.status === 404) return null;
      await conferir(resposta, "GET");
      const dados = await resposta.arrayBuffer();
      return { arrayBuffer: async () => dados };
    },
    async delete(chaves) {
      for (const chave of Array.isArray(chaves) ? chaves : [chaves]) {
        const resposta = await clienteS3().fetch(enderecoDoObjeto(nome, chave), { method: "DELETE" });
        if (resposta.status !== 404) await conferir(resposta, "DELETE");
      }
    },
  };
}
