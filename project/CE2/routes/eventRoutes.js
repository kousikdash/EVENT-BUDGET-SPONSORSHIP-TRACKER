const express = require("express");
const eventController = require("../controllers/eventController");
const requireEntraAuth = require("../middleware/requireEntraAuth");

const router = express.Router();

router.use(requireEntraAuth);
router.get("/", eventController.listEvents);
router.get("/:id", eventController.getEvent);
router.post("/", eventController.createEvent);
router.post("/bootstrap", eventController.bootstrapEvents);
router.put("/:id", eventController.updateEvent);
router.delete("/:id", eventController.removeEvent);

module.exports = router;
