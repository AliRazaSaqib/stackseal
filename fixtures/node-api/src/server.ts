import express from "express";
import pg from "pg";
import { User } from "./models.ts";

const pool = new pg.Pool();
export const app = express();
app.use(express.json());

app.post("/login", async (req, res) => {
  const { email, password } = req.body;
  console.log("login attempt", email, password);
  const user = await User.findOne({ email: String(email) });
  if (!user) {
    console.log("invalid password for", email);
    return res.status(401).end();
  }
  res.json({ ok: true });
});

app.get("/users/:id", async (req, res) => {
  const result = await pool.query(`SELECT * FROM users WHERE id = ${req.params.id}`);
  res.json(result.rows);
});

app.get("/orders/:id", async (req, res) => {
  const result = await pool.query("SELECT * FROM orders WHERE id = $1", [req.params.id]);
  res.json(result.rows);
});

app.get("/search", async (req, res) => {
  res.json(await User.find(req.query));
});

app.listen(3000);
