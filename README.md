# Congestion Flow Lab

Build a modern, interactive web application called Network Congestion Control and Queue Management Simulator.

Create a simple, professional dashboard where users can simulate multiple TCP flows sharing a bottleneck network.

Core features:

- Select TCP algorithms: Tahoe, Reno and Uncontrolled (Fixed Window).

- Select queue management: Drop-Tail or RED.

- Adjustable parameters: Number of flows, link capacity, buffer size and simulation rounds.

- Start, pause and reset simulation controls.

- Visualise packet transmission through senders, router queue and receiver.

- Live animated network simulation showing packet flow, queue buildup and packet drops.

- Interactive charts showing congestion window, queue length, packet loss and link utilisation.

- Display performance metrics: Throughput, packet loss rate, queueing delay and Jain's fairness index.

- Include a comparison dashboard for TCP Tahoe vs Reno and Drop-Tail vs RED.

Design: Use a clean dark-themed networking dashboard with blue and purple accents, modern cards, responsive layout and clear charts.

Make the simulator interactive with working controls and realistic simulation logic. Use React, TypeScript and Recharts. Use sample simulation data where necessary.

This is an academic project demonstration, so prioritise visual clarity, real-time interaction and easy understanding of network congestion behaviour.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://congestion-flow-lab.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/479bcfe8-7fed-41ef-91d6-bd1aa5000a8d).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
