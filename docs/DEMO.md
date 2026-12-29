# Demo

Local demo only: DEMO_MODE=true, seed generates demo accounts and writes credentials to
data/demo-credentials.txt (never commit it). Payment simulator works only in demo mode.
Production must run DEMO_MODE=false; online payment stays disabled until a real hosted
gateway is configured, and no fake success is ever shown.
