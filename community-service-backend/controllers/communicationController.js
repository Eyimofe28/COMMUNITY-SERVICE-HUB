const db = require("../config/db");

const MAX_MESSAGE_LENGTH = 2000;

exports.postMessage = async (req, res) => {
    try {
        const facultyId = req.user.userId;
        const opportunityId = req.params.opportunityId;
        const { message } = req.body;

        if (typeof message !== "string" || !message.trim()) {
            return res.status(400).json({ message: "Message content is required." });
        }
        // Input validation: announcements are short updates (2000 characters at most)
        if (message.trim().length > MAX_MESSAGE_LENGTH) {
            return res.status(400).json({ message: `Announcements can be at most ${MAX_MESSAGE_LENGTH} characters.` });
        }

        if (!/^\d+$/.test(String(opportunityId))) {
            return res.status(400).json({ message: "Invalid opportunity." });
        }

        // Ensure the faculty owns this opportunity
        const { rows: opp } = await db.query(
            'SELECT "Approval_Status" FROM opportunity WHERE "Opportunity_ID" = $1 AND "Faculty_ID" = $2',
            [opportunityId, facultyId]
        );

        if (opp.length === 0) {
            return res.status(403).json({
                message: "You do not have permission to post messages for this opportunity."
            });
        }

        // Announcements only go out for approved opportunities
        if (opp[0].Approval_Status !== "Approved") {
            return res.status(400).json({
                message: "You can post announcements once this opportunity is approved."
            });
        }

        // Insert message
        await db.query(
            `INSERT INTO communication ("Opportunity_ID", "Faculty_ID", "Message_Content")
             VALUES ($1, $2, $3)`,
            [opportunityId, facultyId, message.trim()]
        );

        return res.status(201).json({
            message: "Message posted successfully."
        });

    } catch (error) {
        console.error("Post Message Error:", error);
        return res.status(500).json({ message: "Server error posting message." });
    }
};

exports.getMessages = async (req, res) => {
    try {
        const userId = req.user.userId;
        const opportunityId = req.params.opportunityId;

        if (!/^\d+$/.test(String(opportunityId))) {
            return res.status(400).json({ message: "Invalid opportunity." });
        }

        // 1. Is this user the faculty who created the opportunity?
        const { rows: ownerCheck } = await db.query(
            'SELECT * FROM opportunity WHERE "Opportunity_ID" = $1 AND "Faculty_ID" = $2',
            [opportunityId, userId]
        );

        const isOwner = ownerCheck.length > 0;

        // 2. Is this student registered?
        const { rows: studentCheck } = await db.query(
            'SELECT * FROM registration WHERE "Opportunity_ID" = $1 AND "Student_ID" = $2',
            [opportunityId, userId]
        );

        const isRegisteredStudent = studentCheck.length > 0;

        // ALLOW ACCESS ONLY IF ONE OF THESE IS TRUE. Approvers have no special
        // access: like any faculty member they read only their own opportunities'
        // announcements (covered by isOwner).
        if (!isOwner && !isRegisteredStudent) {
            return res.status(403).json({
                message: "You do not have permission to view messages for this opportunity."
            });
        }

        // Fetch messages
        const { rows: messages } = await db.query(
            `SELECT
                c."Communication_ID",
                c."Message_Content",
                c."Timestamp",
                u."First_Name" AS "Faculty_First_Name",
                u."Last_Name" AS "Faculty_Last_Name"
             FROM communication c
             JOIN users u ON c."Faculty_ID" = u."User_ID"
             WHERE c."Opportunity_ID" = $1
             ORDER BY c."Timestamp" ASC, c."Communication_ID" ASC`,
            [opportunityId]
        );

        // id: unique per announcement, used by the frontend as the list key (L8)
        const normalized = messages.map(msg => ({
            id: msg.Communication_ID,
            message: msg.Message_Content,
            senderRole: "Faculty",
            timestamp: msg.Timestamp,
            senderName: `${msg.Faculty_First_Name} ${msg.Faculty_Last_Name}`
        }));

        return res.status(200).json({
            message: "Messages retrieved successfully.",
            messages: normalized
        });


    } catch (error) {
        console.error("Get Messages Error:", error);
        return res.status(500).json({ message: "Server error retrieving messages." });
    }
};
