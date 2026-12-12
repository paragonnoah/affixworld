import { NOT_ADMIN_ERR_MSG, UNAUTHED_ERR_MSG } from "@shared/const";
import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import { ZodError } from "zod";
import type { TrpcContext } from "./context";

const t = initTRPC.context<TrpcContext>().create({
  transformer: superjson,
  errorFormatter(opts) {
    const { shape, error } = opts;
    // Zod validation failures default to a raw JSON-stringified issue array as
    // the message — turn that into a plain, human-readable sentence instead.
    if (error.cause instanceof ZodError) {
      const message = error.cause.issues
        .map(issue => {
          const field = issue.path.join(".");
          return field ? `${field}: ${issue.message}` : issue.message;
        })
        .join("; ");
      return { ...shape, message: message || shape.message };
    }
    return shape;
  },
});

export const router = t.router;
export const publicProcedure = t.procedure;

const requireUser = t.middleware(async opts => {
  const { ctx, next } = opts;

  if (!ctx.user) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: UNAUTHED_ERR_MSG });
  }

  return next({
    ctx: {
      ...ctx,
      user: ctx.user,
    },
  });
});

export const protectedProcedure = t.procedure.use(requireUser);

export const adminProcedure = t.procedure.use(
  t.middleware(async opts => {
    const { ctx, next } = opts;

    if (!ctx.user || ctx.user.role !== "admin") {
      throw new TRPCError({ code: "FORBIDDEN", message: NOT_ADMIN_ERR_MSG });
    }

    const result = await next({
      ctx: {
        ...ctx,
        user: ctx.user,
      },
    });
    if (opts.type === "mutation" && result.ok) {
      import("../db").then(async ({ getRawPoolExport }) => {
        try {
          const pool = await getRawPoolExport();
          if (pool) await pool.execute(
            "INSERT INTO adminAuditLogs (actorUserId,action,status,error) VALUES (?,?,?,?)",
            [ctx.user!.id, opts.path, "succeeded", null]
          );
        } catch {}
      });
    }
    return result;
  })
);
