# Cafe QR Ordering System

Changing Manual Menu to QR Code Digital Menu for a Cafe Management System.

## What it does

- Customer scans the QR code on the table and opens the menu. No login, no app.
- The table number comes from the link, for example `index.html?table=5`.
- Customer chooses food and drinks, adds a note, and sends the order.
- Chef logs in and sees orders live on the kitchen screen.
- Chef accepts the order, chooses waiting minutes, then marks Ready and Done.
- Customer sees the order status: received, preparing, ready.
- Customer can call the waiter from the menu page.
- Owner logs in to change the menu, prices, sold-out items and daily special.
- Owner manages tables, prints QR codes, manages staff roles, and sees today's orders and cash total.
- Menu supports English and Amharic names.
- Payment is cash at the cafe.

## Technology

- Plain HTML, CSS and vanilla JavaScript. No frameworks and no build tools.
- Supabase for database, login and realtime updates.
- GitHub for code and Vercel for free hosting.

## Pages

- `index.html` - customer menu and ordering
- `login.html` - chef and owner login
- `kitchen.html` - chef live orders and waiter calls
- `admin.html` - owner menu, tables, QR codes, staff and today's sales

## Security

- The browser uses only the Supabase publishable/anon key.
- Row Level Security protects the database.
- Anyone can read the menu and create an order.
- Only logged-in staff can read and update orders.
- Only the owner can change menu, tables and staff.
- Order prices are checked in the database, not trusted from the customer phone.
- The secret/service-role key is never used in this website.
