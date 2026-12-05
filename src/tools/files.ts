import { z } from "zod";
import { constants } from "node:fs";
import { open, realpath } from "node:fs/promises";
import { basename, isAbsolute, relative, resolve, sep } from "node:path";
import type { RegisterFn } from "./helpers.js";
import { jsonResult, safe } from "./helpers.js";

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

async function readUpload(filePath: string): Promise<Uint8Array<ArrayBuffer>> {
  const configuredDir = process.env.CLICKMEETING_UPLOAD_DIR;
  if (!configuredDir || !isAbsolute(configuredDir)) {
    throw new Error("File uploads require an absolute CLICKMEETING_UPLOAD_DIR.");
  }

  const uploadDir = await realpath(configuredDir);
  const source = await realpath(resolve(uploadDir, filePath));
  const pathFromUploadDir = relative(uploadDir, source);
  if (pathFromUploadDir === ".." || pathFromUploadDir.startsWith(`..${sep}`) || isAbsolute(pathFromUploadDir)) {
    throw new Error("The file must be inside CLICKMEETING_UPLOAD_DIR.");
  }

  const file = await open(source, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stats = await file.stat();
    if (!stats.isFile()) throw new Error("The upload source must be a regular file.");
    const { size } = stats;
    if (size > MAX_UPLOAD_BYTES) throw new Error("The upload exceeds the 25 MiB limit.");

    // Read one extra byte to detect growth without reading an unbounded file.
    const data = new Uint8Array(size + 1);
    let offset = 0;
    while (offset < data.length) {
      const { bytesRead } = await file.read(data, offset, data.length - offset, offset);
      if (bytesRead === 0) break;
      offset += bytesRead;
    }
    if (offset > size) throw new Error("The upload source grew while it was being read.");
    return data.subarray(0, offset);
  } finally {
    await file.close();
  }
}

export const registerFileTools: RegisterFn = (server, client) => {
  server.registerTool(
    "list_files",
    {
      title: "List file library",
      description: "List files in the account library or in a specific room's library.",
      inputSchema: {
        room_id: z.number().int().positive().optional().describe("Omit to list account files."),
      },
    },
    safe(async ({ room_id }) => {
      const path = room_id === undefined ? "/file-library" : `/file-library/conferences/${room_id}`;
      const data = await client.get(path);
      return jsonResult(data);
    }),
  );

  server.registerTool(
    "upload_file",
    {
      title: "Upload file to account or room library",
      description:
        "Upload a local file from CLICKMEETING_UPLOAD_DIR (up to 25 MiB). Omit room_id for the account library or provide it to upload directly to that room.",
      inputSchema: {
        file_path: z
          .string()
          .min(1)
          .describe("Path relative to CLICKMEETING_UPLOAD_DIR, or an absolute path inside it."),
        filename: z
          .string()
          .min(1)
          .regex(/^[^/\\\r\n]+$/)
          .optional()
          .describe("Override the stored file name (defaults to the basename)."),
        room_id: z.number().int().positive().optional().describe("Upload to this room's library."),
      },
    },
    safe(async ({ file_path, filename, room_id }) => {
      const data = await readUpload(file_path);
      const path = room_id === undefined ? "/file-library" : `/file-library/conferences/${room_id}`;
      const result = await client.postMultipart(path, {
        data,
        filename: filename ?? basename(file_path),
      });
      return jsonResult(result);
    }),
  );
};
