const express = require('express');
const jwt = require('jsonwebtoken');
const cookieParser = require('cookie-parser');
const cors = require('cors');
require('dotenv').config();
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');

const app = express();
const port = process.env.PORT || 3000;


app.use(cors({
    origin: 'http://localhost:5173',
    credentials: true
}));

app.use(express.json());
app.use(cookieParser());

const verifyToken = (req, res, next) => {
    const token = req?.cookies?.token;
    if (!token) return res.status(401).json({ error: 'Unauthorized' });

    try {
        const decoded = jwt.verify(token, process.env.JWT_ACCESS_SECRET_KEY);
        req.user = decoded;
        next();
    } catch {
        res.status(403).json({ error: 'Forbidden' });
    }
};


const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@cluster0.gggmkxr.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0`;

const client = new MongoClient(uri, {
    serverApi: {
        version: ServerApiVersion.v1,
        strict: true,
        deprecationErrors: true,
    }
});

async function run() {
    try {
        await client.connect();
        const artifactsCollection = client.db('historicalArtifactsDB').collection('artifacts');
        const usersCollection = client.db('historicalArtifactsDB').collection('users');

        app.post('/jwt', async (req, res) => {
            const userInfo = req.body;

            const token = jwt.sign(userInfo, process.env.JWT_ACCESS_SECRET_KEY, { expiresIn: '15d' });

            res.cookie('token', token, {
                httpOnly: true,
                secure: false
            })

            res.send({ success: true })

        })
        
        app.post('/logout', (req, res) => {
            res.clearCookie('token', {
                httpOnly: true,
                secure: false, 
                sameSite: 'lax',
                path: '/',
            });
            res.status(200).json({ message: 'Logged out successfully' });
        });



        app.get('/allartifacts', async (req, res) => {
            const result = await artifactsCollection.find().toArray();
            res.send(result);
        });
        app.get('/allartifacts_top6', async (req, res) => {
            try {
                const result = await artifactsCollection
                    .find()
                    .sort({ likeCount: -1 })
                    .limit(6)
                    .toArray();

                res.send(result);
            } catch (error) {
                console.error('Error fetching top artifacts:', error);
                res.status(500).send({ message: 'Internal Server Error' });
            }
        });

        app.post('/artifacts/by-ids', verifyToken, async (req, res) => {
            const { ids } = req.body;
            if (!Array.isArray(ids)) return res.status(400).json({ error: 'ids must be an array' });

            try {
                const objectIds = ids.map(id => new ObjectId(id));
                const artifacts = await artifactsCollection.find({ _id: { $in: objectIds } }).toArray();
                res.json(artifacts);
            } catch (err) {
                res.status(500).json({ error: 'Server error' });
            }
        });

        app.post('/addartifacts', verifyToken, async (req, res) => {
            const newArtifact = req.body;
            console.log(newArtifact);
            const result = await artifactsCollection.insertOne(newArtifact);
            res.send(result);
        })


        app.get('/artifacts/:id', verifyToken, async (req, res) => {
            const id = req.params.id;
            const artifact = await artifactsCollection.findOne({ _id: new ObjectId(id) });
            res.send(artifact);
        });


        app.patch('/artifacts/:id/like', verifyToken, async (req, res) => {
            const id = req.params.id;
            const { likeCount } = req.body;

            const result = await artifactsCollection.updateOne(
                { _id: new ObjectId(id) },
                { $set: { likeCount: likeCount } }
            );
            res.send(result);
        });

        app.put('/artifacts/:id', verifyToken, async (req, res) => {
            try {
                const id = req.params.id;
                const updatedArtifact = req.body;

                const result = await artifactsCollection.updateOne(
                    { _id: new ObjectId(id) },
                    { $set: updatedArtifact }
                );

                res.send(result);
            } catch (err) {
                res.status(500).send({ message: 'Error updating artifact', error: err.message });
            }
        });

        app.post("/myartifacts", verifyToken, async (req, res) => {
            try {
                const { email } = req.body;
                const query = { artifactAdderEmail: email };
                const result = await artifactsCollection.find(query).toArray();
                res.send(result);
            } catch (error) {
                res.status(500).send({ message: "Server error", error: error.message });
            }
        });

        app.delete('/artifacts/:id', verifyToken, async (req, res) => {
            const id = req.params.id;

            try {
                const result = await artifactsCollection.deleteOne({ _id: new ObjectId(id) });
                res.send(result);
            } catch (error) {
                res.status(500).send({ message: "Error deleting artifact", error: error.message });
            }
        });

        // user related api

        app.get('/users/:email', verifyToken, async (req, res) => {
            const email = req.params.email;

            try {
                const user = await usersCollection.findOne({ email });
                if (!user) return res.status(404).json({ error: 'User not found' });
                res.json(user);
            } catch (err) {
                res.status(500).json({ error: 'Server error' });
            }
        });


        app.post('/users', async (req, res) => {
            const { email } = req.body;

            if (!email) return res.status(400).json({ error: 'Email is required' });

            try {
                const existingUser = await usersCollection.findOne({ email });

                if (existingUser) {
                    return res.status(200).json(existingUser);
                }

                const newUser = {
                    email,
                    likedArtifacts: [],
                    createdAt: new Date()
                };

                const result = await usersCollection.insertOne(newUser);
                res.status(201).json(newUser);

            } catch (err) {
                console.error(err);
                res.status(500).json({ error: 'Internal server error' });
            }
        });

        app.patch('/users/like', verifyToken, async (req, res) => {
            const { email, artifactId } = req.body;
            if (!email || !artifactId) return res.status(400).json({ error: 'Missing email or artifactId' });

            try {
                const update = await usersCollection.updateOne(
                    { email },
                    { $addToSet: { likedArtifacts: new ObjectId(artifactId) } }
                );

                update.matchedCount
                    ? res.status(200).json({ message: 'Liked successfully' })
                    : res.status(404).json({ error: 'User not found' });

            } catch (err) {
                res.status(500).json({ error: 'Server error' });
            }
        });

        app.patch('/users/unlike', verifyToken, async (req, res) => {
            const { email, artifactId } = req.body;

            if (!email || !artifactId) {
                return res.status(400).json({ error: 'Email and artifactId are required' });
            }

            try {
                const result = await usersCollection.updateOne(
                    { email },
                    { $pull: { likedArtifacts: new ObjectId(artifactId) } }
                );

                if (result.matchedCount === 0) {
                    return res.status(404).json({ error: 'User not found' });
                }

                res.status(200).json({ message: 'Artifact unliked successfully' });
            } catch (err) {
                console.error(err);
                res.status(500).json({ error: 'Server error' });
            }
        });



        // Send a ping to confirm a successful connection
        await client.db("admin").command({ ping: 1 });
        console.log("Pinged your deployment. You successfully connected to MongoDB!");
    } finally {
        // Ensures that the client will close when you finish/error
        //await client.close();
    }
}
run().catch(console.dir);

//GET api and listen port

app.get('/', (req, res) => {
    res.send('Historical Artifacts Tracker  server is live.');
});

app.listen(port, () => {
    console.log(`Historical Artifacts Tracker server is running on port ${port}`);
});
