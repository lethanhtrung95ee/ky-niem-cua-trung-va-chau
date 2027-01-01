import { createHash } from "node:crypto";

// A small in-memory GitHub with just the endpoints the app uses, so tests never touch real data.

interface Repo { private: boolean; refs: Map<string, string>; blobs: Map<string, Buffer>; trees: Map<string, Map<string, string>>; commits: Map<string, { tree: string; parents: string[]; message: string }> }
export interface Reply { status: number; body?: unknown; raw?: Buffer; headers?: Record<string, string> }
export interface Call { method: string; path: string; headers: Record<string, string>; body?: any }

const sha1 = (data: string | Buffer) => createHash("sha1").update(data).digest("hex");
const blobSha = (b: Buffer) => sha1(Buffer.concat([Buffer.from(`blob ${b.length}\0`), b]));

export class FakeGitHub {
  repos = new Map<string, Repo>();
  calls: Call[] = [];
  token = "github_pat_test";
  /** Lets a test answer a call itself, or change things just before it is handled. */
  intercept?: (call: Call) => Reply | "offline" | undefined | void;

  create(name: string, { empty = false, isPrivate = true } = {}) {
    const repo: Repo = { private: isPrivate, refs: new Map(), blobs: new Map(), trees: new Map(), commits: new Map() };
    this.repos.set(name, repo);
    if (!empty) this.commit(repo, new Map([["README.md", this.addBlob(repo, Buffer.from("# hi\n"))]]), "init");
    return repo;
  }
  private addBlob(repo: Repo, b: Buffer) {
    const sha = blobSha(b);
    repo.blobs.set(sha, b);
    return sha;
  }
  private addTree(repo: Repo, files: Map<string, string>) {
    const sha = sha1(JSON.stringify([...files].sort()));
    repo.trees.set(sha, files);
    return sha;
  }
  private addCommit(repo: Repo, tree: string, parents: string[], message: string) {
    const sha = sha1(tree + parents + message + repo.commits.size);
    repo.commits.set(sha, { tree, parents, message });
    return sha;
  }
  private commit(repo: Repo, files: Map<string, string>, message: string) {
    const head = repo.refs.get("main");
    repo.refs.set("main", this.addCommit(repo, this.addTree(repo, files), head ? [head] : [], message));
  }
  files(name: string) {
    const repo = this.repos.get(name)!, head = repo.refs.get("main");
    return head ? repo.trees.get(repo.commits.get(head)!.tree)! : new Map<string, string>();
  }
  text(name: string, path: string) {
    return this.repos.get(name)!.blobs.get(this.files(name).get(path)!)!.toString("utf8");
  }
  history(name: string) {
    const repo = this.repos.get(name)!, out: string[] = [];
    for (let at = repo.refs.get("main"); at; at = repo.commits.get(at)!.parents[0]) out.push(repo.commits.get(at)!.message);
    return out;
  }

  /** Whether a file can still be reached from the branch, in any commit. */
  holds(name: string, path: string) {
    const repo = this.repos.get(name)!;
    for (let at = repo.refs.get("main"); at; at = repo.commits.get(at)!.parents[0]) if (repo.trees.get(repo.commits.get(at)!.tree)!.has(path)) return true;
    return false;
  }

  handle(call: Call): Reply | "offline" {
    this.calls.push(call);
    const own = this.intercept?.(call);
    if (own) return own;
    const { method, headers, body } = call, [path] = call.path.split("?");
    if (headers.authorization !== `Bearer ${this.token}`) return { status: 401, body: { message: "Bad credentials" } };
    if (path === "/user") return { status: 200, body: { login: "tester" } };
    if (path === "/graphql") {
      const { id, ref, from, to } = body.variables, target = this.repos.get(id)!;
      if (ref !== "refs/heads/main" || target.refs.get("main") !== from) return { status: 200, body: { errors: [{ message: "Something went wrong" }] } };
      target.refs.set("main", to);
      return { status: 200, body: { data: { updateRefs: { clientMutationId: null } } } };
    }
    const m = /^\/repos\/tester\/([^/]+)(\/.*)?$/.exec(path), repo = m && this.repos.get(m[1]), rest = m?.[2] ?? "";
    if (!repo) return { status: 404, body: { message: "Not Found" } };
    const head = repo.refs.get("main"), empty = { status: 409, body: { message: "Git Repository is empty." } };
    if (rest === "") return { status: 200, body: { private: repo.private, default_branch: "main", node_id: m[1] } };
    if (method === "PUT" && rest.startsWith("/contents/")) {
      this.commit(repo, new Map(this.files(m[1])).set(rest.slice(10), this.addBlob(repo, Buffer.from(body.content, "base64"))), body.message);
      return { status: 201, body: {} };
    }
    if (!head) return empty;
    if (rest === "/git/ref/heads/main") {
      const etag = `W/"${head}"`;
      return headers["if-none-match"] === etag ? { status: 304 } : { status: 200, headers: { etag }, body: { object: { sha: head } } };
    }
    if (method === "PATCH" && rest === "/git/refs/heads/main") {
      if (!body.force && repo.commits.get(body.sha)?.parents[0] !== head) return { status: 422, body: { message: "Update is not a fast forward" } };
      repo.refs.set("main", body.sha);
      return { status: 200, body: {} };
    }
    if (method === "POST" && rest === "/git/blobs") return { status: 201, body: { sha: this.addBlob(repo, Buffer.from(body.content, "base64")) } };
    if (method === "POST" && rest === "/git/trees") {
      const files = new Map(repo.trees.get(body.base_tree));
      if (!repo.trees.has(body.base_tree)) return { status: 422, body: { message: "bad base_tree" } };
      for (const item of body.tree) {
        if (item.content !== undefined) files.set(item.path, this.addBlob(repo, Buffer.from(item.content)));
        else if (item.sha === null) { if (!files.delete(item.path)) return { status: 422, body: { message: "GitRPC::BadObjectState" } }; }
        else if (repo.blobs.has(item.sha)) files.set(item.path, item.sha);
        else return { status: 422, body: { message: "tree.sha does not exist" } };
      }
      return { status: 201, body: { sha: this.addTree(repo, files) } };
    }
    if (method === "POST" && rest === "/git/commits") return { status: 201, body: { sha: this.addCommit(repo, body.tree, body.parents, body.message) } };
    const [, , kind, sha] = rest.split("/");
    if (kind === "commits") return { status: 200, body: { tree: { sha: repo.commits.get(sha)!.tree } } };
    if (kind === "blobs") return repo.blobs.has(sha) ? { status: 200, raw: repo.blobs.get(sha) } : { status: 404, body: {} };
    if (kind === "trees") {
      const files = repo.trees.get(repo.commits.get(sha === "HEAD" ? head : sha)?.tree ?? sha)!;
      return { status: 200, body: { truncated: false, tree: [...files].map(([p, s]) => ({ path: p, type: "blob", sha: s, size: repo.blobs.get(s)!.length })) } };
    }
    return { status: 404, body: { message: "Not Found" } };
  }

  fetch: typeof fetch = async (input, init = {}) => {
    const reply = this.handle({
      method: init.method ?? "GET", path: String(input).replace(/^https?:\/\/[^/]+/, ""),
      headers: Object.fromEntries(new Headers(init.headers)), body: init.body ? JSON.parse(String(init.body)) : undefined,
    });
    if (reply === "offline") throw new TypeError("Failed to fetch");
    const content = reply.raw ? new Uint8Array(reply.raw) : reply.status === 304 ? null : JSON.stringify(reply.body ?? {});
    // Response refuses to be built with 304 plus a body, so null is used above
    return new Response(content, { status: reply.status, headers: reply.headers });
  };
}
