const jwt = require("jsonwebtoken");

const JWT_SECRET = process.env.JWT_SECRET || "faculty-availability-secret";

const authenticateToken = (req, res, next) => {
  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7)
    : null;

  if (!token) {
    return res.status(401).json({ message: "Access token required" });
  }

  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch (error) {
    return res.status(403).json({ message: "Invalid or expired token" });  
  }
};

module.exports = {
  authenticateToken,
  JWT_SECRET,
};
