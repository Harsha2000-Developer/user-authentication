import express, { type Express, type Request, type Response } from 'express';

const app: Express = express();

const data=()=>console.log("data");
app.get('/', (req: Request, res: Response) => {
  res.send('Hello World!');
});

app.listen(8080);