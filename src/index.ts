import express from 'express';
import cors from 'cors';
import axios from 'axios';
import dotenv from 'dotenv';
import cookieParser from 'cookie-parser';
// import { formatContent, getContent } from './controllers/extractAndFormatContent';


dotenv.config();
if(!process.env.DEEPSEEK_API_KEY) throw Error('DeepSeek api key not present in environment variables');
if(!process.env.FRONTEND_URL) throw Error('Frontend URL not present in environment variables');
const app=express();
const PORT= process.env.PORT || 3000;

app.use(express.json());
app.use(cookieParser());
app.use(
    cors({
        origin: process.env.FRONTEND_URL,
        credentials:true
    })
);


// const Test=async()=>{
//     const content= await getContent('https://my-e-bank-1.onrender.com/');
//     // console.log(content);
//     await formatContent(content);
// }
// Test();
