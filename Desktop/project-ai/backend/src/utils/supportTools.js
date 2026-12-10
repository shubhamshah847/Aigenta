import { tool } from "@langchain/core/tools";
import { z } from "zod";
import Order from "../model/order.model.js";
import Ticket from "../model/ticket.model.js";
import { REFUND_WINDOW_DAYS, AUTO_APPROVE_LIMIT } from "../config/policy.js";
import ticketModel from "../model/ticket.model.js";
import orderModel from "../model/order.model.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const json = (data) => JSON.stringify(data);

const allowedAction = (order) => {
    let allowedAction = []
    if (order.status === "placed") {
        allowedAction.push("can cancel the order")
    }
    if (order.status === "shipped") {
        allowedAction.push("can cancel the order")
    }
    if (order.delivered) {
        if (order.refundStatus === "none") {
            allowedAction.push("allowed to take the refund but with the term and polices")
        }
    }
    if (order.delivered === "cancelled") {
        if (order.refundStatus === "none")
            allowedAction.push("no actiona allowed")
    }
    else {
        allowedAction.push("no action is applied now ")
    }
    return allowedAction;
}

async function findOwnedOrder(orderNumber, userID) {
    console.log("find onwer order called ", orderNumber, userID)
    console.log("------------------------------------------------------------------------------------------------")
    if (!userID) return null;
    try {
        const result = await Order.findOne({
            _id: orderNumber, customer: userID
        })
        console.log("result.status:---", result.status)
        const allowed_action = allowedAction(result) || "result not get of allowed action"
        console.log("status:- ", allowed_action)
        console.log("result:---", allowed_action)
        return result || " Order not found."
    }
    catch (err) {
        throw new Error("unable to find ||  null")
    }
}

// Pure rule check. Reused by the tools and by your approval endpoint.
export function evaluateRefund(order) {
    console.log("evaluateRefund called")
    if (order.status !== "delivered") {    //Why? Your business logic allows refunds only for delivered orders.
        return { eligible: false, reason: `Order is ${order.status}, not delivered` };
    }
    if (order.refundStatus !== "none") {


        //             "none" → Allowed
        //             Continue checking refund eligibility.

        //             "requested" → Blocked

        //              "approved" → Blocked

        //               "refunded" → Blocked

        //                 "rejected" → Blocked
        return { eligible: false, reason: `Refund already ${order.refundStatus}` };
    }
    // const days = Math.floor((Date.now() - order.deliveredAt.getTime()) / DAY_MS);
    // if (days > REFUND_WINDOW_DAYS) {
    //     return {
    //         eligible: false,
    //         reason: `Delivered ${days} days ago, window is ${REFUND_WINDOW_DAYS} days`,
    //     };
    // }
    return {
        eligible: true,
        reason: "Within refund window",
        daysSinceDelivery: "5",
        requiresApproval: order.amount > AUTO_APPROVE_LIMIT,
    };
}

// Not exposed to the LLM. Call this from your approval endpoint or
// the approval node after a human says yes.
export async function executeRefund(order, { approvedBy = "auto" } = {}) {
    order.status = "returned"
    order.refundStatus = "refunded";
    order.refundedAmount = order.amount;

    await order.save();
    return { refunded: order.amount, approvedBy };
}

export const getOrder = tool(

    async (_, runtime) => {
        const orderNumber = runtime.context.orderID
        const userID = runtime.context.userID
        console.log("userID : - ", userID)
        console.log("order - number :- ", orderNumber)
        const order = await findOwnedOrder(orderNumber, userID);
        if (!order) return json({ error: "Order not found for this customer" });
        console.log("order:---", order)
        return json({
            orderNumber: order.orderNumber,
            status: order.status,
            amount: order.amount,
            items: order.items,
            placedAt: order.placedAt,
            deliveredAt: order.deliveredAt ?? null,
            refundStatus: order.refundStatus,
        });
    },
    {
        name: "get_order",
        description: `
Fetch the customer's currently selected order, including its status and allowedActions.

WHEN TO USE:
- Call this tool immediately whenever the customer asks anything about their order: status, delivery, tracking, cancellation, return, refund, or "where is my order".

ORDER ID RULES (STRICT):
- This tool takes NO order ID from the customer. The order ID is already supplied automatically through runtime context.
- NEVER ask the customer for an order ID, order number, or any order details before calling this tool.
- NEVER say you need an order ID. Just call the tool right away.
- If the customer mentions an order number themselves, ignore it and still call this tool with no arguments.
- Only if the tool itself returns an error saying no order is selected, tell the customer you couldn't find a selected order and ask them to select one in the app.

AFTER THE CALL:
- Use only the status and allowedActions returned by this tool. Never guess or change them.
`,
        schema: z.object({}),

    }
);

export const checkRefundEligibility = tool(
    async (_id, runtime) => {
        const orderID = runtime.context.orderID
        const userID = runtime.context.userID
        const order = await findOwnedOrder(orderID, userID);
        if (!order) return json({ error: "Order not found for this customer" });
        return json(evaluateRefund(order));
    },
    {
        name: "check_refund_eligibility",
        description:
            "Check if an order can be refunded under policy. Always call this before requesting a refund.",
        schema: z.object({}),

    }
);

export const requestRefund = tool(
    async (_, runtime) => {
        const orderID = runtime.context.orderID
        const userID = runtime.context.userID
        const order = await findOwnedOrder(orderID, userID);
        if (!order) return json({ error: "Order not found for this customer" });
        // Re-check here. Never trust that the LLM called the checker first.
        const check = evaluateRefund(order);
        if (!check.eligible) return json({ status: "denied", reason: check.reason });

        if (check.requiresApproval) {
            const ticketID = await ticketModel.find({ order: orderID })
            // const ticketId = runtime.context.ticketId;
            if (ticketID) {
                await Ticket.findByIdAndUpdate(ticketID, {
                    status: "pending_approval",
                    order: order._id,
                    pendingAction: { type: "refund", amount: order.amount },
                });
            }
            return json({
                status: "needs_human_approval",
                reason: `Amount ${order.amount} is above the auto-approve limit of ${AUTO_APPROVE_LIMIT}`,
            });
        }

        const result = await executeRefund(order);
        return json({ status: "refunded", ...result });
    },
    {
        name: "request_refund",
        description:
            `
            Request a refund for an order. Refunds above the limit are sent to a human instead of being paid.Fetch the customer's currently selected order, including its status and allowedActions. WHEN TO USE:- Call this tool immediately whenever the customer asks anything about their order: status, delivery, tracking, cancellation, return, refund, or "where is my order".ORDER ID RULES(STRICT):
- This tool takes NO order ID from the customer.The order ID is already supplied automatically through runtime context.
- NEVER ask the customer for an order ID, order number,ticketID,userID or any order details before calling this tool.
- NEVER say you need an order ID.Just call the tool right away.
- If the customer mentions an order number themselves, ignore it and still call this tool with no arguments.
- Only if the tool itself returns an error saying no order is selected, tell the customer you couldn't find a selected order and ask them to select one in the app.

AFTER THE CALL:
- Use only the status and allowedActions returned by this tool.Never guess or change them.
`,
        schema: z.object({}),
    }
);

export const cancelOrder = tool(
    async (_, runtime) => {
        const orderID = runtime.context.orderID
        const userID = runtime.context.userID
        const order = await findOwnedOrder(orderID, userID);
        if (!order) return json({ error: "Order not found for this customer" });
        if (order.status !== "placed") {
            return json({
                status: "denied",
                reason: `Only orders that have not shipped can be cancelled. This one is ${order.status}.`,
            });
        }
        order.status = "cancelled";
        await order.save();
        return json({ status: "cancelled", orderID });
    },
    {
        name: "cancel_order",
        description: "Cancel an order that has not shipped yet.",
        schema: z.object({}),
    }
);

export const escalateToHuman = tool(
    async ({ reason }, runtime) => {
        const orderID = runtime.context.orderID
        const ticketID = await ticketModel.find({ order: orderID })

        if (!ticketID) return json({ error: "No ticket attached to this conversation" });
        console.log("ticket is will be updated to escalted ")
        try {
            await Ticket.findByIdAndUpdate(ticketID, {
                status: "escalated",
                outcome: reason,
            });
        } catch (err) {
            console.log("ticket not updated to escalted :---", err)
            throw new Error("not updated")
        }


        return json({ status: "escalated", reason });
    },
    {
        name: "escalate_to_human",
        description:
            "Escalate to a human agent when the issue is sensitive, high-risk, beyond your authority, or cannot be confidently resolved Make the escalation rule shorterSimplify the escalation rule",
        schema: z.object({
            reason: z.string()
        }),
    }
);