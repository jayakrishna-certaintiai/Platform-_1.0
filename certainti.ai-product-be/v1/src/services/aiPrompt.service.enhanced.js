const express = require("express");
const bodyParser = require("body-parser");
const cors = require("cors");
const morgan = require("morgan");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const compression = require("compression");
const path = require("path");

// Import routes
const userRouter = require("../../routes/user.routes");
const projectRouter = require("../../routes/project.routes");
const taskRouter = require("../../routes/task.routes");
const timesheetRouter = require("../../routes/timesheet.routes");
const surveyRouter = require("../../routes/survey.routes");
const aiRouter = require("../../routes/ai.routes");
const chatRouter = require("../../routes/chat.routes");
const ultimateChatRouter = require("../../routes/chat.routes.ultimate.js"); // <--- Imported here

const app = express();

// Middleware
app.use(cors());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));
app.use(helmet());
app.use(morgan("combined"));
app.use(compression());

// Rate limiting
const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100, // Limit each IP to 100 requests per windowMs
});
app.use(limiter);

// Static files
app.use(express.static(path.join(__dirname, "public")));

// Routes
app.use("/api/v1/users", userRouter);
app.use("/api/v1/projects", projectRouter);
app.use("/api/v1/tasks", taskRouter);
app.use("/api/v1/timesheets", timesheetRouter);
app.use("/api/v1/surveys", surveyRouter);
app.use("/api/v1/ai", aiRouter);
app.use("/api/v1/chat", chatRouter);
app.use("/api/v1/chat", ultimateChatRouter); // <--- Added here

// Error handling
app.use((err, req, res, next) => {
    console.error(err.stack);
    res.status(500).send("Something broke!");
});

module.exports = app;