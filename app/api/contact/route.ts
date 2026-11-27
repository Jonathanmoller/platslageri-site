import { NextResponse } from "next/server";
import { Resend } from "resend";
import { createClient } from "@/lib/supabase-server";

function escapeHtml(value: string | null | undefined) {
  return String(value || "Ej angivet").replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };

    return entities[character];
  });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();

    const { name, email, phone, message } = body;

    if (!name || !message) {
      return NextResponse.json(
        {
          error: "Namn och meddelande krävs.",
        },
        { status: 400 },
      );
    }

    const supabase = await createClient();

    const { error } = await supabase.from("contact_messages").insert([
      {
        name,
        email,
        phone,
        message,
      },
    ]);

    if (error) {
      console.error(error);

      return NextResponse.json(
        {
          error: "Kunde inte spara meddelandet.",
        },
        {
          status: 500,
        },
      );
    }

    const { CONTACT_EMAIL, RESEND_FROM, RESEND_API_KEY } = process.env;

    if (!CONTACT_EMAIL || !RESEND_FROM || !RESEND_API_KEY) {
      console.error(
        "Contact notification email was not sent: Resend environment configuration is incomplete.",
      );
    } else {
      try {
        const resend = new Resend(RESEND_API_KEY);
        const { error: emailError } = await resend.emails.send({
          from: RESEND_FROM,
          to: CONTACT_EMAIL,
          replyTo: email || undefined,
          subject: "Ny kontaktförfrågan från webbplatsen",
          html: `
            <div style="font-family: Arial, sans-serif; color: #1f2937; line-height: 1.5; max-width: 640px; margin: 0 auto;">
              <h1 style="font-size: 22px; margin-bottom: 20px;">Ny kontaktförfrågan</h1>
              <table style="width: 100%; border-collapse: collapse;">
                <tr>
                  <th style="padding: 10px; border-bottom: 1px solid #e5e7eb; text-align: left; width: 120px;">Namn</th>
                  <td style="padding: 10px; border-bottom: 1px solid #e5e7eb;">${escapeHtml(name)}</td>
                </tr>
                <tr>
                  <th style="padding: 10px; border-bottom: 1px solid #e5e7eb; text-align: left;">E-post</th>
                  <td style="padding: 10px; border-bottom: 1px solid #e5e7eb;">${escapeHtml(email)}</td>
                </tr>
                <tr>
                  <th style="padding: 10px; border-bottom: 1px solid #e5e7eb; text-align: left;">Telefon</th>
                  <td style="padding: 10px; border-bottom: 1px solid #e5e7eb;">${escapeHtml(phone)}</td>
                </tr>
                <tr>
                  <th style="padding: 10px; border-bottom: 1px solid #e5e7eb; text-align: left; vertical-align: top;">Meddelande</th>
                  <td style="padding: 10px; border-bottom: 1px solid #e5e7eb; white-space: pre-wrap;">${escapeHtml(message)}</td>
                </tr>
              </table>
            </div>
          `,
        });

        if (emailError) {
          console.error("Resend contact notification failed:", {
            name: emailError.name,
            statusCode: emailError.statusCode,
          });
        }
      } catch (emailError) {
        console.error("Resend contact notification failed:", {
          name: emailError instanceof Error ? emailError.name : "UnknownError",
        });
      }
    }

    return NextResponse.json({
      success: true,
    });
  } catch (error) {
    console.error(error);

    return NextResponse.json(
      {
        error: "Något gick fel.",
      },
      {
        status: 500,
      },
    );
  }
}
